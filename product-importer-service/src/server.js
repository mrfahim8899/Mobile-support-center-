import express from "express";
import { createHash } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { chromium } from "playwright";
import sharp from "sharp";
import * as cheerio from "cheerio";
import { lookup } from "node:dns/promises";
import net from "node:net";

const app = express();
app.use(express.json({ limit: "64kb" }));
const authClient = new OAuth2Client();
if (process.env.NODE_ENV !== "test" && !getApps().length) initializeApp({ storageBucket: process.env.FIREBASE_STORAGE_BUCKET });
const db = () => getFirestore(getApp(), process.env.FIRESTORE_DATABASE_ID);
const PORT = Number(process.env.PORT || 8080);
const STORAGE_BUCKET = process.env.FIREBASE_STORAGE_BUCKET;
const ALLOWED_HOSTS = (process.env.PRODUCT_IMPORT_ALLOWED_HOSTS || "oraimoshop.com")
  .split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 8;
const PLACEHOLDER_RE = /placeholder|no[-_ ]?image|default[-_ ]?image|blank\.|spacer|transparent/i;

export function isPublicIp(ip) {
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
    return v === "::1" ? false : !(v === "::" || v.startsWith("fc") || v.startsWith("fd") ||
      v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") ||
      v.startsWith("ff") || v.startsWith("::ffff:") || v.startsWith("2001:db8:") ||
      v.startsWith("2001:10:") || v.startsWith("2001:20:") || v.startsWith("2001:0:") ||
      v.startsWith("2002:") || v.startsWith("64:ff9b:1:"));
  }
  return false;
}

export async function validateAllowedUrl(raw, allowedHosts = ALLOWED_HOSTS) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid product URL."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("Only standard HTTPS product URLs are accepted.");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!allowedHosts.some((domain) => host === domain || host.endsWith("." + domain))) {
    throw new Error("এই ওয়েবসাইটটি এখন Import Allowlist-এ নেই। Admin manual entry ব্যবহার করুন।");
  }
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some((record) => !isPublicIp(record.address))) {
    throw new Error("URL নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।");
  }
  url.hash = "";
  return url;
}

async function readLimited(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); throw new Error("Source response exceeds the allowed size."); }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
export function isCaptchaHtml(html) {
  return /captcha|g-recaptcha|hcaptcha|cf-challenge|challenge-platform|turnstile|verify you are human|access denied/i.test(String(html || ""));
}
function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const nested = value.map((v) => typeof v === "string" ? v : "").find(Boolean);
      if (nested) return nested.trim();
    }
  }
  return null;
}
export function numericPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(/[,\s৳$€£]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function findProductJsonLd(value) {
  if (Array.isArray(value)) {
    for (const item of value) { const found = findProductJsonLd(item); if (found) return found; }
  } else if (value && typeof value === "object") {
    const type = value["@type"];
    if ((Array.isArray(type) ? type : [type]).some((t) => String(t || "").toLowerCase() === "product")) return value;
    if (value["@graph"]) return findProductJsonLd(value["@graph"]);
    for (const child of Object.values(value)) {
      if (child && typeof child === "object") { const found = findProductJsonLd(child); if (found) return found; }
    }
  }
  return null;
}
export function parseHtml(html, sourceUrl) {
  const $ = cheerio.load(html);
  let product = null;
  $('script[type="application/ld+json"]').each((_, element) => {
    if (product) return;
    try { product = findProductJsonLd(JSON.parse($(element).contents().text())); } catch {}
  });
  const meta = (selector) => $(selector).attr("content") || null;
  const offers = Array.isArray(product?.offers) ? product.offers[0] : product?.offers;
  const images = [];
  const addImage = (value) => {
    for (const item of (Array.isArray(value) ? value : [value])) {
      const candidate = typeof item === "string" ? item : item?.url || item?.contentUrl;
      if (!candidate) continue;
      try {
        const url = new URL(candidate, sourceUrl);
        if (url.protocol === "https:" && !PLACEHOLDER_RE.test(url.href) && !images.includes(url.href)) images.push(url.href);
      } catch {}
    }
  };
  addImage(product?.image);
  addImage(meta('meta[property="og:image"]'));
  addImage(meta('meta[name="twitter:image"]'));
  $('img').each((_, el) => addImage($(el).attr("data-src") || $(el).attr("data-lazy-src") || $(el).attr("src")));
  const priceRaw = firstString(offers?.price, meta('meta[property="product:price:amount"]'), meta('meta[property="og:price:amount"]'));
  const priceCurrency = firstString(offers?.priceCurrency, meta('meta[property="product:price:currency"]'), meta('meta[property="og:price:currency"]'));
  const availability = firstString(offers?.availability, meta('meta[property="product:availability"]'));
  const specs = {};
  const description = firstString(product?.description, meta('meta[name="description"]'), meta('meta[property="og:description"]'));
  const brandValue = typeof product?.brand === "string" ? product.brand : product?.brand?.name;
  const sku = firstString(product?.sku, product?.mpn);
  const barcode = firstString(product?.gtin13, product?.gtin12, product?.gtin14, product?.gtin8);
  $("table tr").each((_, tr) => {
    const cells = $(tr).find("th,td").map((__, td) => $(td).text().trim()).get();
    if (cells.length >= 2 && cells[0] && cells[1]) specs[cells[0].slice(0,80)] = cells[1].slice(0,300);
  });
  $("dl").each((_, dl) => {
    $(dl).find("dt").each((__, dt) => {
      const key = $(dt).text().trim();
      const value = $(dt).next("dd").text().trim();
      if (key && value) specs[key.slice(0,80)] = value.slice(0,300);
    });
  });
  const warrantyEntry = Object.entries(specs).find(([key]) => /warranty|guarantee/i.test(key));
  const compatibilityEntry = Object.entries(specs).find(([key]) => /compatible models|compatibility/i.test(key));
  const compatibleModels = compatibilityEntry ? String(compatibilityEntry[1]).split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean).slice(0,80) : null;
  const title = firstString(product?.name, meta('meta[property="og:title"]'), $("h1").first().text(), $("title").text());
  return {
    sourceUrl, title, brand: firstString(brandValue), sku, barcode,
    description, warranty: warrantyEntry ? warrantyEntry[1] : null, compatibleModels, sourcePrice: numericPrice(priceRaw),
    sourceCurrency: priceCurrency ? priceCurrency.toUpperCase() : null,
    stock: availability ? (/instock|in stock/i.test(availability) ? true : /outofstock|out of stock/i.test(availability) ? false : null) : null,
    specs, images: images.slice(0, 30),
    fieldSources: {
      title: product?.name ? "jsonld:name" : meta('meta[property="og:title"]') ? "opengraph:title" : "html:title",
      brand: brandValue ? "jsonld:brand" : null,
      sourcePrice: offers?.price ? "jsonld:offers.price" : priceRaw ? "meta:price" : null,
      sourceCurrency: priceCurrency ? "jsonld/meta:priceCurrency" : null,
      images: product?.image ? "jsonld:image" : "opengraph/html:image",
      description: product?.description ? "jsonld:description" : "meta:description",
      sku: product?.sku ? "jsonld:sku" : null,
      barcode: barcode ? "jsonld:gtin" : null,
      specs: Object.keys(specs).length ? "html:specification-table" : null,
      warranty: warrantyEntry ? "html:specification-table" : null,
      compatibleModels: compatibilityEntry ? "html:compatibility-specification" : null
    }
  };
}
function needsMoreData(product) {
  return !product.title || !product.sourcePrice || !product.images.length;
}
function mergeProduct(a, b) {
  const merged = { ...a };
  for (const key of ["title","brand","sku","barcode","description","sourcePrice","sourceCurrency","stock"]) {
    if ((merged[key] === null || merged[key] === undefined || merged[key] === "") && b[key] !== null && b[key] !== undefined && b[key] !== "") merged[key] = b[key];
  }
  merged.images = [...new Set([...(a.images || []), ...(b.images || [])])].slice(0,30);
  merged.specs = { ...(a.specs || {}), ...(b.specs || {}) };
  merged.fieldSources = { ...(a.fieldSources || {}), ...(b.fieldSources || {}) };
  return merged;
}
export function categoryFor(text) {
  const s = String(text || "").toLowerCase();
  if (/charger|adapter|powercube/.test(s)) return "Charger";
  if (/cable|wire/.test(s)) return "Cable";
  if (/cover|case/.test(s)) return "Cover";
  if (/glass|screen protector/.test(s)) return "Glass";
  if (/earbud|headphone|speaker|audio|tws/.test(s)) return "Audio";
  if (/power ?bank/.test(s)) return "PowerBank";
  return "Other";
}
function cleanText(value, max=3000) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max) : null;
}
export function draftFrom(product, jobId) {
  const category = categoryFor([product.title, product.description].join(" "));
  const title = cleanText(product.title,180);
  const model = cleanText(product.sku,120) || ("MSC-" + createHash("sha256").update(product.sourceUrl).digest("hex").slice(0,10).toUpperCase());
  const warnings = [];
  if (!product.sourcePrice) warnings.push("সোর্স দাম পাওয়া যায়নি; Admin নিজে যাচাই করবেন।");
  if (!product.images.length) warnings.push("পণ্যের ছবি পাওয়া যায়নি; Publish বন্ধ থাকবে।");
  if (!product.brand) warnings.push("Brand নিশ্চিত নয়।");
  if (!product.sku) warnings.push("Source Model/SKU পাওয়া যায়নি; অভ্যন্তরীণ SKU তৈরি করা হয়েছে।");
  if (!product.description) warnings.push("Description পাওয়া যায়নি।");
  if (product.sourceCurrency && product.sourceCurrency !== "BDT") warnings.push("Source currency BDT নয়; Admin-এর যাচাই প্রয়োজন।");
  return {
    sourceUrl: product.sourceUrl, jobId, jobStatus: "needs_review", productStatus: "draft", currency: "BDT",
    sku: model, brand: cleanText(product.brand,80), category, warranty: cleanText(product.warranty,160),
    title_en: title, title_bn: null,
    sourcePrice: product.sourcePrice, sourceCurrency: product.sourceCurrency,
    costPrice: null, mrp: null, sellingPrice: product.sourceCurrency === "BDT" ? product.sourcePrice : null,
    stock: null, barcode: cleanText(product.barcode,80),
    shortDesc_en: cleanText(product.description,1200), shortDesc_bn: null,
    specs: Object.keys(product.specs || {}).length ? product.specs : null,
    compatibleModels: product.compatibleModels || null, images: [], variants: null, warnings,
    fieldSources: { ...(product.fieldSources || {}), sku: product.sku ? (product.fieldSources?.sku || "jsonld:sku") : "generated:sourceUrl-hash" },
    sourceAvailability: product.stock, imageStatus: "pending",
    createdAt: new Date(), updatedAt: new Date()
  };
}
async function downloadImage(rawUrl, allowedRoot, jobId) {
  const url = await validateAllowedUrl(rawUrl);
  if (url.hostname !== allowedRoot && !url.hostname.endsWith("." + allowedRoot)) throw new Error("Image host is outside the source domain.");
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12000), headers: { "User-Agent": "MobileSupportCenterProductImporter/1.0" } });
  if (response.status >= 300 && response.status < 400) throw new Error("Image redirect blocked for safety.");
  if (!response.ok) throw new Error("Image fetch failed.");
  const type = response.headers.get("content-type") || "";
  if (!type.startsWith("image/")) throw new Error("Source URL is not an image.");
  const buffer = await readLimited(response, MAX_IMAGE_BYTES);
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error("Image size is invalid.");
  const metadata = await sharp(buffer, { limitInputPixels: 25_000_000 }).metadata();
  if (!metadata.width || !metadata.height || metadata.width < 180 || metadata.height < 180) throw new Error("Image is too small.");
  const webp = await sharp(buffer).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const hash = createHash("sha256").update(webp).digest("hex");
  if (!STORAGE_BUCKET) throw new Error("Firebase Storage bucket is not configured.");
  const token = createHash("sha256").update(jobId + ":" + hash).digest("hex");
  const objectPath = "product-images/importer/" + jobId + "-" + hash + ".webp";
  const file = getStorage().bucket(STORAGE_BUCKET).file(objectPath);
  const [exists] = await file.exists();
  if (!exists) await file.save(webp, {
    resumable: false,
    validation: "crc32c",
    metadata: {
      contentType: "image/webp",
      cacheControl: "public,max-age=31536000,immutable",
      metadata: { firebaseStorageDownloadTokens: token, sourceHash: hash }
    }
  });
  const encodedPath = encodeURIComponent(objectPath);
  const bucketName = getStorage().bucket(STORAGE_BUCKET).name;
  return { url: "https://firebasestorage.googleapis.com/v0/b/" + bucketName + "/o/" + encodedPath + "?alt=media&token=" + token, hash };
}
async function renderWithPlaywright(url) {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox","--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ javaScriptEnabled: true, serviceWorkers: "block" });
    await context.route("**/*", async (route) => {
      const requestUrl = route.request().url();
      try {
        const parsed = await validateAllowedUrl(requestUrl);
        await route.continue({ url: parsed.href });
      } catch { await route.abort("blockedbyclient"); }
    });
    const page = await context.newPage();
    const response = await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 25000 });
    if (response && (response.status() === 403 || response.status() === 429)) {
      throw new Error("SOURCE_BLOCKED: ওয়েবসাইট 403/Rate Limit দিয়েছে। CAPTCHA বা Block বাইপাস করা হবে না; Manual Entry ব্যবহার করুন।");
    }
    await page.waitForTimeout(1800);
    const html = await page.content();
    return { html, status: response?.status() || 0, title: await page.title() };
  } finally { await browser.close(); }
}
async function verifyTask(req) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) throw new Error("Missing Cloud Tasks identity token.");
  const ticket = await authClient.verifyIdToken({ idToken: match[1], audience: process.env.CLOUD_RUN_URL });
  const payload = ticket.getPayload();
  if (!payload?.email || payload.email !== process.env.TASK_INVOKER_SERVICE_ACCOUNT) throw new Error("Task invoker identity is not authorized.");
}
app.get("/health", (_req,res) => res.status(200).json({ ok:true }));
app.post("/tasks/import-product", async (req,res) => {
  try {
    await verifyTask(req);
    const { jobId, sourceUrl, uid } = req.body || {};
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(String(jobId || "")) || typeof uid !== "string" || !uid) return res.status(400).json({ error:"Invalid task payload." });
    const source = await validateAllowedUrl(sourceUrl);
    const jobRef = db().collection("productImportJobs").doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists || jobSnap.data().createdBy !== uid) return res.status(404).json({ error:"Import job not found." });
    const existingDraftSnap = await db().collection("productImportDrafts").doc(jobId).get();
    if (existingDraftSnap.exists) {
      const existingDraft = existingDraftSnap.data();
      if (existingDraft?.productStatus === "published") return res.status(200).json({ ok:true, jobId, alreadyPublished:true });
      await jobRef.set({ jobStatus:"needs_review", draftId:jobId, updatedAt:new Date() }, { merge:true });
      return res.status(200).json({ ok:true, jobId, draftId:jobId, alreadyCreated:true });
    }
    await jobRef.set({ jobStatus:"fetching", updatedAt: new Date() }, { merge:true });
    let html = "";
    let response;
    try {
      response = await fetch(source, { redirect:"manual", signal:AbortSignal.timeout(18000), headers:{ "User-Agent":"Mozilla/5.0 (compatible; MobileSupportCenterImporter/1.0)" } });
      if (response.status === 403 || response.status === 429 || response.status === 503) {
        throw new Error("SOURCE_BLOCKED: ওয়েবসাইট 403/Rate Limit দিয়েছে। CAPTCHA বা Block বাইপাস করা হবে না; Manual Entry ব্যবহার করুন।");
      }
      if (response.status >= 300 && response.status < 400) throw new Error("Redirect blocked. Check the product URL manually.");
      if (!response.ok) throw new Error("Source page returned HTTP " + response.status + ".");
      const length = Number(response.headers.get("content-length") || 0);
      if (length > MAX_HTML_BYTES) throw new Error("Source page is too large.");
      html = (await readLimited(response, MAX_HTML_BYTES)).toString("utf8");
      if (isCaptchaHtml(html)) throw new Error("SOURCE_BLOCKED: CAPTCHA/anti-bot challenge পাওয়া গেছে। Bypass করা হবে না; Manual Entry ব্যবহার করুন।");
    } catch (error) {
      if (String(error.message).includes("SOURCE_BLOCKED")) throw error;
      html = "";
    }
    let product = html ? parseHtml(html, source.href) : null;
    if (!product || needsMoreData(product)) {
      const rendered = await renderWithPlaywright(source);
      if (rendered.status === 403 || rendered.status === 429) throw new Error("SOURCE_BLOCKED: ওয়েবসাইট 403/Rate Limit দিয়েছে। CAPTCHA বা Block বাইপাস করা হবে না; Manual Entry ব্যবহার করুন।");
      if (isCaptchaHtml(rendered.html)) throw new Error("SOURCE_BLOCKED: CAPTCHA/anti-bot challenge পাওয়া গেছে। Bypass করা হবে না; Manual Entry ব্যবহার করুন।");
      const renderedProduct = parseHtml(rendered.html, source.href);
      product = product ? mergeProduct(product, renderedProduct) : renderedProduct;
    }
    if (!product?.title) throw new Error("Product title পাওয়া যায়নি। Admin manual entry ব্যবহার করুন।");
    const draft = draftFrom(product, jobId);
    const uploaded = [];
    const imageHashes = new Set();
    const imageErrors = [];
    const allowedRoot = ALLOWED_HOSTS.find((domain) => source.hostname === domain || source.hostname.endsWith("." + domain));
    for (const imageUrl of product.images.slice(0, MAX_IMAGES)) {
      try {
        const stored = await downloadImage(imageUrl, allowedRoot, jobId);
        if (!imageHashes.has(stored.hash)) { uploaded.push(stored.url); imageHashes.add(stored.hash); }
      } catch (error) { imageErrors.push(String(error.message || error)); }
    }
    draft.images = uploaded;
    draft.imageStatus = uploaded.length ? "stored" : "missing";
    if (imageErrors.length) draft.warnings.push("কিছু ছবি সংরক্ষণ করা যায়নি।");
    if (!uploaded.length) draft.warnings.push("Firebase Storage-এ কোনো ছবি সংরক্ষণ হয়নি; Publish বন্ধ থাকবে।");
    const draftRef = db().collection("productImportDrafts").doc(jobId);
    await draftRef.create(draft);
    await jobRef.set({ jobStatus:"needs_review", draftId:jobId, updatedAt:new Date(), warnings:draft.warnings }, { merge:true });
    return res.status(200).json({ ok:true, jobId, draftId:jobId });
  } catch (error) {
    const message = String(error?.message || error).slice(0,500);
    const jobId = req.body?.jobId;
    if (jobId && /^[A-Za-z0-9_-]{20,40}$/.test(jobId)) {
      await db().collection("productImportJobs").doc(jobId).set({
        jobStatus:"failed", error:message, manualEntryRequired:/403|CAPTCHA|Block|blocked/i.test(message), updatedAt:new Date()
      }, { merge:true }).catch(() => {});
    }
    const manual = /SOURCE_BLOCKED|CAPTCHA|403|Rate Limit|allowlist|Allowlist/i.test(message);
    return res.status(manual ? 200 : 503).json({ ok:false, error:message, manualEntryRequired:manual });
  }
});
if (process.env.NODE_ENV !== "test") app.listen(PORT, () => console.log("MSC Product Importer listening on", PORT));
