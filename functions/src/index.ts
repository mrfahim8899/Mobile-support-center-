import { createHash, randomInt } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { GoogleAuth } from "google-auth-library";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();

const databaseId = defineString("FIRESTORE_DATABASE_ID");
const emailJsServiceId = defineString("EMAILJS_SERVICE_ID");
const emailJsTemplateId = defineString("EMAILJS_TEMPLATE_ID");
const emailJsUserId = defineString("EMAILJS_USER_ID");
const otpHashSecret = defineSecret("OTP_HASH_SECRET");
const emailJsPrivateKey = defineSecret("EMAILJS_PRIVATE_KEY");
const region = "asia-south1";
const googleAuth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/datastore"],
});

function firestoreBaseUrl(): string {
  const projectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT;
  if (!projectId) throw new HttpsError("internal", "Firebase project ID is unavailable.");
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId.value()}/documents`;
}

function documentName(path: string): string {
  return firestoreBaseUrl() + "/" + path;
}

function encodeValue(value: unknown): Record<string, unknown> {
  if (value === null) return { nullValue: "NULL_VALUE" };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeValue) } };
  }
  if (typeof value === "object") {
    return { mapValue: { fields: encodeFields(value as Record<string, unknown>) } };
  }
  throw new Error("Unsupported Firestore value.");
}

function encodeFields(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, encodeValue(value)])
  );
}

function decodeValue(value: Record<string, any>): any {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return new Date(value.timestampValue);
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  return null;
}

function decodeFields(fields: Record<string, Record<string, any>>): Record<string, any> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

async function firestoreRequest(
  path: string,
  options: {
    method?: string;
    body?: Record<string, unknown>;
    params?: Record<string, string | string[] | undefined>;
    allowNotFound?: boolean;
  } = {}
): Promise<any> {
  const token = await googleAuth.getAccessToken();
  if (!token) throw new HttpsError("internal", "Could not obtain Google Cloud access token.");
  const url = new URL(path.startsWith(":")
    ? firestoreBaseUrl() + path
    : firestoreBaseUrl() + "/" + path);
  for (const [key, value] of Object.entries(options.params || {})) {
    if (Array.isArray(value)) value.forEach((item) => url.searchParams.append(key, item));
    else if (value !== undefined) url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  if (options.allowNotFound && response.status === 404) return null;
  if (!response.ok) {
    let message = "Firestore request failed (" + response.status + ").";
    try {
      const error = await response.json() as { error?: { message?: string } };
      message = error.error?.message || message;
    } catch {}
    throw new HttpsError("internal", message);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function getDocument(path: string, transaction?: string): Promise<Record<string, any> | null> {
  const document = await firestoreRequest(path, {
    params: transaction ? { transaction } : {},
    allowNotFound: true,
  });
  return document ? decodeFields(document.fields || {}) : null;
}

async function patchDocument(path: string, data: Record<string, unknown>): Promise<void> {
  const fieldPaths = Object.keys(data);
  if (!fieldPaths.length) return;
  await firestoreRequest(path, {
    method: "PATCH",
    params: { "updateMask.fieldPaths": fieldPaths },
    body: { fields: encodeFields(data) },
  });
}

async function beginTransaction(): Promise<string> {
  const result = await firestoreRequest(":beginTransaction", {
    method: "POST",
    body: { options: { readWrite: {} } },
  });
  if (!result?.transaction) throw new HttpsError("internal", "Could not start OTP verification transaction.");
  return result.transaction as string;
}

async function commitWrites(
  transaction: string,
  writes: Record<string, unknown>[]
): Promise<void> {
  await firestoreRequest(":commit", {
    method: "POST",
    body: { transaction, writes },
  });
}

async function rollbackTransaction(transaction: string): Promise<void> {
  try {
    await firestoreRequest(":rollback", {
      method: "POST",
      body: { transaction },
    });
  } catch {}
}

async function listDocuments(collectionPath: string): Promise<Array<{ name: string }>> {
  const documents: Array<{ name: string }> = [];
  let pageToken: string | undefined;
  do {
    const response = await firestoreRequest(collectionPath, {
      params: { pageSize: "1000", pageToken },
    });
    documents.push(...(response.documents || []).map((document: { name: string }) => ({ name: document.name })));
    pageToken = response.nextPageToken as string | undefined;
  } while (pageToken);
  return documents;
}

async function queryByUser(collectionId: string, uid: string): Promise<Array<{ name: string }>> {
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId, allDescendants: true }],
        where: {
          fieldFilter: {
            field: { fieldPath: "userId" },
            op: "EQUAL",
            value: { stringValue: uid },
          },
        },
      },
    },
  });
  return (response || [])
    .filter((item: { document?: { name: string } }) => item.document)
    .map((item: { document: { name: string } }) => ({ name: item.document.name }));
}

async function deleteDocuments(names: string[]): Promise<void> {
  const uniqueNames = [...new Set(names)];
  for (let index = 0; index < uniqueNames.length; index += 450) {
    const writes = uniqueNames.slice(index, index + 450).map((name) => ({ delete: name }));
    await firestoreRequest(":commit", { method: "POST", body: { writes } });
  }
}

const emailKey = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

const otpHash = (email: string, code: string) =>
  createHash("sha256")
    .update(email.trim().toLowerCase() + ":" + code + ":" + otpHashSecret.value())
    .digest("hex");

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export const sendRegistrationOtp = onCall(
  { region, secrets: [otpHashSecret, emailJsPrivateKey], maxInstances: 5 },
  async (request) => {
    const email = cleanString(request.data?.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpsError("invalid-argument", "Enter a valid email address.");
    }

    try {
      await getAuth().getUserByEmail(email);
      throw new HttpsError("already-exists", "An account already exists for this email.");
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if ((error as { code?: string }).code !== "auth/user-not-found") {
        throw new HttpsError("internal", "Could not check the email address.");
      }
    }

    const clientIp = request.rawRequest.ip || "unknown";
    const ipLimitPath = "registrationOtpIpLimits/" + emailKey(clientIp);
    const ipLimit = await getDocument(ipLimitPath);
    const now = Date.now();
    const windowStart = ipLimit?.windowStartedAt instanceof Date ? ipLimit.windowStartedAt.getTime() : 0;
    const recentCount = windowStart && now - windowStart < 60 * 60_000
      ? Number(ipLimit?.count || 0)
      : 0;
    if (recentCount >= 10) {
      throw new HttpsError("resource-exhausted", "Too many verification emails were requested from this network. Try again later.");
    }

    const otpPath = "registrationOtps/" + emailKey(email);
    const previous = await getDocument(otpPath);
    const lastSentAt = previous?.sentAt instanceof Date ? previous.sentAt.getTime() : 0;
    if (lastSentAt && Date.now() - lastSentAt < 60_000) {
      throw new HttpsError("resource-exhausted", "Please wait before requesting another code.");
    }

    const code = String(randomInt(100000, 1_000_000));
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: emailJsServiceId.value(),
        template_id: emailJsTemplateId.value(),
        user_id: emailJsUserId.value(),
        accessToken: emailJsPrivateKey.value(),
        template_params: { to_email: email, otp_code: code },
      }),
    });

    if (!response.ok) {
      throw new HttpsError("unavailable", "Email delivery failed. Please try again later.");
    }

    await patchDocument(ipLimitPath, {
      windowStartedAt: windowStart && now - windowStart < 60 * 60_000 ? new Date(windowStart) : new Date(now),
      count: recentCount + 1,
    });
    await patchDocument(otpPath, {
      codeHash: otpHash(email, code),
      sentAt: new Date(now),
      expiresAt: new Date(now + 5 * 60_000),
      attempts: 0,
    });
    return { sent: true, expiresInSeconds: 300 };
  }
);

export const completeRegistration = onCall(
  { region, secrets: [otpHashSecret], maxInstances: 5 },
  async (request) => {
    const name = cleanString(request.data?.name, 100);
    const email = cleanString(request.data?.email, 254).toLowerCase();
    const password = typeof request.data?.password === "string" ? request.data.password : "";
    const phone = cleanString(request.data?.phone, 30);
    const code = typeof request.data?.code === "string" ? request.data.code.trim() : "";

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6 || password.length > 128 || !/^\d{6}$/.test(code)) {
      throw new HttpsError("invalid-argument", "Registration details or verification code are invalid.");
    }

    const otpPath = "registrationOtps/" + emailKey(email);
    const transaction = await beginTransaction();
    let verification = "missing";
    try {
      const data = await getDocument(otpPath, transaction);
      if (data) {
        const expiresAt = data.expiresAt instanceof Date ? data.expiresAt.getTime() : 0;
        const attempts = Number(data.attempts || 0);
        if (!expiresAt || expiresAt <= Date.now()) {
          verification = "expired";
          await commitWrites(transaction, [{ delete: documentName(otpPath) }]);
        } else if (attempts >= 5) {
          verification = "locked";
          await commitWrites(transaction, [{ delete: documentName(otpPath) }]);
        } else if (data.codeHash !== otpHash(email, code)) {
          verification = "incorrect";
          await commitWrites(transaction, [{
            update: {
              name: documentName(otpPath),
              fields: encodeFields({ attempts: attempts + 1 }),
            },
            updateMask: { fieldPaths: ["attempts"] },
          }]);
        } else {
          verification = "verified";
          await commitWrites(transaction, [{ delete: documentName(otpPath) }]);
        }
      } else {
        await rollbackTransaction(transaction);
      }
    } catch (error) {
      await rollbackTransaction(transaction);
      throw error;
    }

    if (verification !== "verified") {
      const message = verification === "expired"
        ? "The verification code has expired. Request a new one."
        : verification === "locked"
          ? "Too many incorrect attempts. Request a new code."
          : verification === "incorrect"
            ? "The verification code is incorrect."
            : "No active verification code was found. Request a new one.";
      throw new HttpsError("failed-precondition", message);
    }

    try {
      const user = await getAuth().createUser({
        email,
        password,
        displayName: name,
        emailVerified: true,
      });
      try {
        await patchDocument("users/" + user.uid, {
          userId: user.uid,
          name,
          email,
          phone,
          createdAt: new Date(),
        });
      } catch (error) {
        await getAuth().deleteUser(user.uid);
        throw error;
      }
      return { uid: user.uid, emailVerified: true };
    } catch (error) {
      if ((error as { code?: string }).code === "auth/email-already-exists") {
        throw new HttpsError("already-exists", "An account already exists for this email.");
      }
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("internal", "Account creation failed. Request a new verification code and try again.");
    }
  }
);

export const deleteCustomerAccount = onCall(
  { region, maxInstances: 3 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in before deleting your account.");
    const authTime = Number(request.auth?.token.auth_time || 0) * 1000;
    if (!authTime || Date.now() - authTime > 5 * 60_000) {
      throw new HttpsError("failed-precondition", "Please sign in again before deleting your account.");
    }

    const paths: string[] = [documentName("users/" + uid)];
    for (const collectionId of ["cartItems", "orders", "repairOrders"]) {
      const documents = await listDocuments("users/" + uid + "/" + collectionId);
      paths.push(...documents.map((document) => document.name));
    }

    const [orders, reviews, questions] = await Promise.all([
      queryByUser("orders", uid),
      queryByUser("reviews", uid),
      queryByUser("questions", uid),
    ]);
    paths.push(...orders.map((document) => document.name));
    paths.push(...reviews.map((document) => document.name));
    paths.push(...questions.map((document) => document.name));

    await getStorage().bucket().deleteFiles({ prefix: "repair-photos/" + uid + "/" });
    await deleteDocuments(paths);
    await getAuth().deleteUser(uid);
    return { deleted: true };
  }
);

import { startProductUrlImport, publishProductImportDraft } from "./product-importer.js";
export { startProductUrlImport, publishProductImportDraft };
