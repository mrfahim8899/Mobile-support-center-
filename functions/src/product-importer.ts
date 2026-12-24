import { randomUUID } from "node:crypto";
import { getApp } from "firebase-admin/app";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { CloudTasksClient } from "@google-cloud/tasks";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";

const region = "asia-south1";
const databaseId = defineString("FIRESTORE_DATABASE_ID");
const projectId = defineString("GCLOUD_PROJECT_ID", { default: "gen-lang-client-0403862543" });
const queueLocation = defineString("PRODUCT_IMPORT_QUEUE_LOCATION", { default: "asia-south1" });
const queueId = defineString("PRODUCT_IMPORT_QUEUE_ID", { default: "msc-product-import" });
const serviceUrl = defineString("PRODUCT_IMPORT_SERVICE_URL");
const taskServiceAccount = defineString("PRODUCT_IMPORT_TASK_SERVICE_ACCOUNT");
const allowedHosts = defineString("PRODUCT_IMPORT_ALLOWED_HOSTS", { default: "oraimoshop.com" });
const tasks = new CloudTasksClient();
const db = () => getFirestore(getApp(), databaseId.value());

function requireAdmin(request: { auth?: { uid: string; token: Record<string, unknown> } | null }): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Admin sign-in required.");
  if (request.auth?.token.admin !== true) throw new HttpsError("permission-denied", "Admin claim required.");
  return uid;
}
function publicAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const p = ip.split(".").map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && (p[1] === 0 || p[1] === 168)) ||
      (p[0] === 192 && p[1] === 0 && p[2] === 2) ||
      (p[0] === 192 && p[1] === 88 && p[2] === 99) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
      (p[0] === 198 && p[1] === 51 && p[2] === 100) ||
      (p[0] === 203 && p[1] === 0 && p[2] === 113) || p[0] >= 224);
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    return v !== "::" && v !== "::1" && !v.startsWith("fc") && !v.startsWith("fd") &&
      !v.startsWith("fe8") && !v.startsWith("fe9") && !v.startsWith("fea") && !v.startsWith("feb") &&
      !v.startsWith("ff") && !v.startsWith("::ffff:") && !v.startsWith("2001:db8:") &&
      !v.startsWith("2001:10:") && !v.startsWith("2001:20:") && !v.startsWith("2001:0:") &&
      !v.startsWith("2002:") && !v.startsWith("64:ff9b:1:");
  }
  return false;
}
async function validateSourceUrl(raw: unknown): Promise<URL> {
  if (typeof raw !== "string" || raw.length > 2048) throw new HttpsError("invalid-argument", "একটি সঠিক Product URL দিন।");
  let url: URL;
  try { url = new URL(raw); } catch { throw new HttpsError("invalid-argument", "একটি সঠিক Product URL দিন।"); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new HttpsError("invalid-argument", "শুধু HTTPS Product URL গ্রহণ করা হবে।");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const allow = allowedHosts.value().split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
  if (!allow.some((domain) => host === domain || host.endsWith("." + domain))) {
    throw new HttpsError("failed-precondition", "এই Website Import Allowlist-এ নেই। Admin manual entry ব্যবহার করুন।");
  }
  const addresses = await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((item) => !publicAddress(item.address))) {
    throw new HttpsError("invalid-argument", "URL নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।");
  }
  url.hash = "";
  return url;
}

export const startProductUrlImport = onCall(
  { region, maxInstances: 3, timeoutSeconds: 30 },
  async (request) => {
    const uid = requireAdmin(request);
    const source = await validateSourceUrl(request.data?.sourceUrl);
    if (!serviceUrl.value() || !taskServiceAccount.value() || !projectId.value()) {
      throw new HttpsError("failed-precondition", "Product Import service configuration সম্পূর্ণ নয়।");
    }
    const jobId = randomUUID().replace(/-/g, "");
    const now = FieldValue.serverTimestamp();
    const jobRef = db().collection("productImportJobs").doc(jobId);
    await jobRef.create({
      sourceUrl: source.href,
      createdBy: uid,
      jobStatus: "queued",
      productStatus: "draft",
      createdAt: now,
      updatedAt: now,
      error: null,
      draftId: null
    });
    try {
      const parent = tasks.queuePath(projectId.value(), queueLocation.value(), queueId.value());
      const payload = Buffer.from(JSON.stringify({ jobId, sourceUrl: source.href, uid })).toString("base64");
      await tasks.createTask({
        parent,
        task: {
          httpRequest: {
            httpMethod: "POST",
            url: serviceUrl.value().replace(/\/$/, "") + "/tasks/import-product",
            headers: { "Content-Type": "application/json" },
            body: payload,
            oidcToken: {
              serviceAccountEmail: taskServiceAccount.value(),
              audience: serviceUrl.value()
            }
          }
        }
      });
    } catch (error) {
      await jobRef.set({
        jobStatus: "failed",
        error: "Cloud Tasks queue তৈরি করা যায়নি। Infrastructure configuration যাচাই করুন।",
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
      throw new HttpsError("unavailable", "Import queue চালু করা যায়নি।");
    }
    return { jobId, jobStatus: "queued" };
  }
);

const ALLOWED_CATEGORIES = ["Charger","Cable","Cover","Glass","Audio","PowerBank","Other"];
const placeholder = /placeholder|no[-_ ]?image|default[-_ ]?image|blank\.|spacer|transparent/i;
function validMoney(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
export const publishProductImportDraft = onCall(
  { region, maxInstances: 3, timeoutSeconds: 30 },
  async (request) => {
    const uid = requireAdmin(request);
    const draftId = String(request.data?.draftId || "").trim();
    if (!/^[a-f0-9]{32}$/.test(draftId)) throw new HttpsError("invalid-argument", "Draft ID সঠিক নয়।");
    const firestore = db();
    const draftRef = firestore.collection("productImportDrafts").doc(draftId);
    const jobRef = firestore.collection("productImportJobs").doc(draftId);
    const draftSnap = await draftRef.get();
    if (!draftSnap.exists) throw new HttpsError("not-found", "Draft পাওয়া যায়নি।");
    const draft = draftSnap.data()!;
    if (draft.productStatus !== "draft" || draft.jobStatus !== "needs_review") {
      throw new HttpsError("failed-precondition", "শুধু Review সম্পন্ন Draft Publish করা যাবে।");
    }
    if (!validMoney(draft.costPrice)) throw new HttpsError("failed-precondition", "Cost Price না থাকলে Publish করা যাবে না।");
    if (typeof draft.title_en !== "string" || !draft.title_en.trim() || typeof draft.brand !== "string" || !draft.brand.trim() || !ALLOWED_CATEGORIES.includes(draft.category)) {
      throw new HttpsError("failed-precondition", "Product Name, Brand ও Category যাচাই করুন।");
    }
    if (!validMoney(draft.sellingPrice)) throw new HttpsError("failed-precondition", "Selling Price দিতে হবে।");
    if (validMoney(draft.mrp) && draft.mrp <= draft.sellingPrice) throw new HttpsError("failed-precondition", "MRP অবশ্যই Selling Price-এর চেয়ে বেশি হতে হবে।");
    const images = Array.isArray(draft.images) ? draft.images.filter((v: unknown) =>
      typeof v === "string" && /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/product-images%2Fimporter%2F/.test(v) && !placeholder.test(v)
    ) : [];
    if (!images.length || draft.imageStatus !== "stored") {
      throw new HttpsError("failed-precondition", "Firebase Storage-এ সঠিক Product Image সংরক্ষণ না হলে Publish করা যাবে না।");
    }
    const productId = String(Date.now());
    const productRef = firestore.collection("products").doc(productId);
    const privateRef = firestore.collection("productImportPrivate").doc(productId);
    await firestore.runTransaction(async (tx) => {
      const latest = await tx.get(draftRef);
      if (!latest.exists || latest.data()?.productStatus !== "draft" || latest.data()?.jobStatus !== "needs_review") {
        throw new HttpsError("aborted", "Draft ইতিমধ্যে পরিবর্তিত হয়েছে। আবার Refresh করুন।");
      }
      const currentDraft = latest.data()!;
      if (!validMoney(currentDraft.costPrice)) throw new HttpsError("failed-precondition", "Cost Price না থাকলে Publish করা যাবে না।");
      if (typeof currentDraft.title_en !== "string" || !currentDraft.title_en.trim() || typeof currentDraft.brand !== "string" || !currentDraft.brand.trim() || !ALLOWED_CATEGORIES.includes(currentDraft.category)) {
        throw new HttpsError("failed-precondition", "Product Name, Brand ও Category যাচাই করুন।");
      }
      if (!validMoney(currentDraft.sellingPrice)) throw new HttpsError("failed-precondition", "Selling Price দিতে হবে।");
      if (validMoney(currentDraft.mrp) && currentDraft.mrp <= currentDraft.sellingPrice) throw new HttpsError("failed-precondition", "MRP অবশ্যই Selling Price-এর চেয়ে বেশি হতে হবে।");
      const currentImages = Array.isArray(currentDraft.images) ? currentDraft.images.filter((v: unknown) =>
        typeof v === "string" && /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/product-images%2Fimporter%2F/.test(v) && !placeholder.test(v)
      ) : [];
      if (!currentImages.length || currentDraft.imageStatus !== "stored") throw new HttpsError("failed-precondition", "Firebase Storage-এ সঠিক Product Image সংরক্ষণ না হলে Publish করা যাবে না।");
      const sourceDuplicate = await tx.get(firestore.collection("productImportPrivate").where("sourceUrl", "==", currentDraft.sourceUrl).limit(1));
      const legacySourceDuplicate = await tx.get(firestore.collection("products").where("sourceUrl", "==", currentDraft.sourceUrl).limit(1));
      if (!sourceDuplicate.empty || !legacySourceDuplicate.empty) throw new HttpsError("already-exists", "এই Source URL-এর Product আগে থেকেই আছে; কোনো Overwrite করা হয়নি।");
      if (currentDraft.sku) {
        const skuDuplicate = await tx.get(firestore.collection("products").where("modelSku", "==", currentDraft.sku).limit(1));
        const legacySkuDuplicate = await tx.get(firestore.collection("products").where("sku", "==", currentDraft.sku).limit(1));
        if (!skuDuplicate.empty || !legacySkuDuplicate.empty) throw new HttpsError("already-exists", "এই SKU আগে থেকেই আছে; কোনো Overwrite করা হয়নি।");
      }
      if (currentDraft.barcode) {
        const barcodeDuplicate = await tx.get(firestore.collection("productImportPrivate").where("barcode", "==", currentDraft.barcode).limit(1));
        const legacyBarcodeDuplicate = await tx.get(firestore.collection("products").where("barcode", "==", currentDraft.barcode).limit(1));
        if (!barcodeDuplicate.empty || !legacyBarcodeDuplicate.empty) throw new HttpsError("already-exists", "এই Barcode আগে থেকেই আছে; কোনো Overwrite করা হয়নি।");
      }
      const sellingPrice = currentDraft.sellingPrice;
      const compatibilityField = currentDraft.category === "Cover" ? "compatibleCoverModels" : currentDraft.category === "Glass" ? "compatibleGlassModels" : "compatiblePartModels";
      const compatibility = Array.isArray(currentDraft.compatibleModels) ? currentDraft.compatibleModels : [];
      const typeCode = currentDraft.category === "Charger" ? "chg" : currentDraft.category === "Cable" ? "cab" : currentDraft.category === "Cover" ? "cas" : currentDraft.category === "PowerBank" ? "pb" : currentDraft.category === "Audio" ? (/speaker|microphone|\bmic\b/i.test(currentDraft.title_en) ? "spk" : "bud") : "std";
      tx.create(productRef, {
        id: Number(productId), name: currentDraft.title_en, title_bn: currentDraft.title_bn || null, brand: currentDraft.brand,
        modelSku: currentDraft.sku || null, warranty: currentDraft.warranty || null,
        specifications: currentDraft.specs || {}, description: currentDraft.shortDesc_en || "",
        price: sellingPrice, currency: "BDT", originalPrice: validMoney(currentDraft.mrp) ? currentDraft.mrp : null,
        category: currentDraft.category, type: typeCode,
        productSubcategory: currentDraft.category, imageUrl: currentImages[0], images: currentImages.slice(0,4),
        stockQuantity: Number.isInteger(currentDraft.stock) && currentDraft.stock >= 0 ? currentDraft.stock : null,
        stock: Number.isInteger(currentDraft.stock) && currentDraft.stock >= 0 ? currentDraft.stock : null,
        inStock: Number.isInteger(currentDraft.stock) && currentDraft.stock >= 0 ? currentDraft.stock > 0 : null,
        [compatibilityField]: compatibility, shortDesc_bn: currentDraft.shortDesc_bn || null,
        productStatus: "published",
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        createdBy: uid
      });
      tx.create(privateRef, {
        sourceUrl: currentDraft.sourceUrl, sourcePrice: currentDraft.sourcePrice ?? null,
        sourceCurrency: currentDraft.sourceCurrency ?? null, costPrice: currentDraft.costPrice,
        barcode: currentDraft.barcode || null, sourceAvailability: currentDraft.sourceAvailability ?? null,
        fieldSources: currentDraft.fieldSources || {},
        createdAt: FieldValue.serverTimestamp(), approvedBy: uid
      });
      tx.update(draftRef, {
        productStatus: "published", publishedProductId: productId,
        approvedBy: uid, approvedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      tx.set(jobRef, { jobStatus: "imported", productStatus: "published", publishedProductId: productId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
    return { published: true, productId };
  }
);
