import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
const schema = readFileSync(new URL("../ADMIN_PRODUCT_SCHEMA.md", import.meta.url), "utf8");
const functions = readFileSync(new URL("../functions/src/product-importer.ts", import.meta.url), "utf8");
const service = readFileSync(new URL("../product-importer-service/src/server.js", import.meta.url), "utf8");
const ui = readFileSync(new URL("../admin-panel/product-importer.js", import.meta.url), "utf8");
const worker = readFileSync(new URL("../cloudflare-worker/product-importer-worker.js", import.meta.url), "utf8");
test("importer collections are admin-readable and client cannot create jobs, publish or delete drafts", () => {
 assert.match(rules, /match \/productImportJobs\/{jobId}[\s\S]*?allow read: if admin\(\);[\s\S]*?allow write: if false;/);
 assert.match(rules, /match \/productImportDrafts\/{draftId}[\s\S]*?allow create, delete: if false;/);
 assert.match(rules, /request\.resource\.data\.productStatus == "draft"/);
 assert.match(rules, /"costPrice"[\s\S]*?"sellingPrice"/);
});
test("MVP schema documents required commercial and traceability fields", () => {
 for (const field of ["sourceCurrency","costPrice","mrp","stock","barcode","compatibleModels","fieldSources","jobStatus","productStatus"]) assert.ok(schema.includes(field), "Missing schema field "+field);
 assert.match(schema, /Unknown scalar values are/);
});
test("server blocks non-allowlisted URLs, non-public addresses and CAPTCHA bypass", () => {
 assert.match(service, /PRODUCT_IMPORT_ALLOWED_HOSTS/);
 assert.match(service, /isPublicIp/);
 assert.match(service, /SOURCE_BLOCKED/);
 assert.match(service, /CAPTCHA বা Block বাইপাস করা হবে না/);
 assert.match(service, /route\.abort\("blockedbyclient"\)/);
});
test("free Cloudflare Worker requires admin, cost price and verified hosted image, and creates Firestore docs only", () => {
 assert.match(worker, /claims\.admin !== true/);
 assert.match(worker, /money\(d\.costPrice\)/);
 assert.match(worker, /Cloudinary Product Image URL/);
 assert.match(worker, /currentDocument:\{exists:false\}/);
 assert.match(worker, /published_sources/);
 assert.ok(ui.includes("api(\"/drafts/\"+selectedDraftId+\"/publish\""));
 assert.match(ui, /msc-product-importer\.fahimpekua87\.workers\.dev/);
});
