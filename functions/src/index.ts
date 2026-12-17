import { createHash, randomInt } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();

const databaseId = defineString("FIRESTORE_DATABASE_ID");
const emailJsServiceId = defineString("EMAILJS_SERVICE_ID");
const emailJsTemplateId = defineString("EMAILJS_TEMPLATE_ID");
const emailJsUserId = defineString("EMAILJS_USER_ID");
const otpHashSecret = defineSecret("OTP_HASH_SECRET");

const region = "asia-south1";
const db = () => getFirestore(undefined, databaseId.value());
const emailKey = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const otpHash = (email: string, code: string) =>
  createHash("sha256")
    .update(`${email.trim().toLowerCase()}:${code}:${otpHashSecret.value()}`)
    .digest("hex");

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export const sendRegistrationOtp = onCall(
  { region, secrets: [otpHashSecret], maxInstances: 5 },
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

    const ref = db().collection("registrationOtps").doc(emailKey(email));
    const now = Date.now();
    const previous = await ref.get();
    const lastSentAt = previous.get("sentAt") as Timestamp | undefined;
    if (lastSentAt && now - lastSentAt.toMillis() < 60_000) {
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
        template_params: { to_email: email, otp_code: code },
      }),
    });

    if (!response.ok) {
      throw new HttpsError("unavailable", "Email delivery failed. Please try again later.");
    }

    await ref.set({
      codeHash: otpHash(email, code),
      sentAt: Timestamp.fromMillis(now),
      expiresAt: Timestamp.fromMillis(now + 5 * 60_000),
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

    const ref = db().collection("registrationOtps").doc(emailKey(email));
    const verification = await db().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return "missing";
      const data = snapshot.data()!;
      const expiresAt = data.expiresAt as Timestamp | undefined;
      const attempts = Number(data.attempts || 0);
      if (!expiresAt || expiresAt.toMillis() <= Date.now()) {
        transaction.delete(ref);
        return "expired";
      }
      if (attempts >= 5) {
        transaction.delete(ref);
        return "locked";
      }
      if (data.codeHash !== otpHash(email, code)) {
        transaction.update(ref, { attempts: attempts + 1 });
        return "incorrect";
      }
      transaction.delete(ref);
      return "verified";
    });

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
      await db().collection("users").doc(user.uid).set({
        userId: user.uid,
        name,
        email,
        phone,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { uid: user.uid, emailVerified: true };
    } catch (error) {
      if ((error as { code?: string }).code === "auth/email-already-exists") {
        throw new HttpsError("already-exists", "An account already exists for this email.");
      }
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

    const userRef = db().collection("users").doc(uid);
    await db().recursiveDelete(userRef);

    const bucket = getStorage().bucket();
    await bucket.deleteFiles({ prefix: "repair-photos/" + uid + "/" });

    for (const collectionId of ["reviews", "questions"]) {
      const feedback = await db().collectionGroup(collectionId).where("userId", "==", uid).get();
      let feedbackBatch = db().batch();
      let feedbackCount = 0;
      for (const item of feedback.docs) {
        feedbackBatch.delete(item.ref);
        feedbackCount++;
        if (feedbackCount === 450) {
          await feedbackBatch.commit();
          feedbackBatch = db().batch();
          feedbackCount = 0;
        }
      }
      if (feedbackCount > 0) await feedbackBatch.commit();
    }

    const orders = await db().collection("orders").where("userId", "==", uid).get();
    let batch = db().batch();
    let count = 0;
    for (const order of orders.docs) {
      batch.delete(order.ref);
      count++;
      if (count === 450) {
        await batch.commit();
        batch = db().batch();
        count = 0;
      }
    }
    if (count > 0) await batch.commit();

    await getAuth().deleteUser(uid);
    return { deleted: true };
  }
);
