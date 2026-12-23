import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("./app.js", import.meta.url), "utf8");
const schema = readFileSync(new URL("../ADMIN_PRODUCT_SCHEMA.md", import.meta.url), "utf8");

test("Product Form exposes all requested product, price, compatibility and image fields", () => {
  const ids = [
    "pName", "pBrand", "pSku", "pCategory", "pType", "pWarranty",
    "pPrice", "pOriginal", "pStock", "pColors", "pDescription", "pSpecs",
    "pCompatibleBattery", "pCompatibleDisplay", "pCompatibleParts",
    "pCompatibleCover", "pCompatibleGlass", "pImageUrl", "pImage",
    "productImagePreviews"
  ];
  for (const id of ids) assert.match(html, new RegExp('id="' + id + '"'), "Missing form control: " + id);
  assert.match(html, /Regular \/ MRP Price \(৳\)/);
  assert.match(html, /Description \(English\)/);
});

test("Single AI Auto-Fill maps grounded price, MRP and compatibility into the form", () => {
  assert.match(app, /const suggestedPrice = Number\(product\.suggestedPriceBDT\)/);
  assert.match(app, /const originalPrice = Number\(product\.originalPriceBDT\)/);
  assert.match(app, /product\.compatibility\?\.\[field\]/);
  assert.match(app, /originalPrice <= price/);
  assert.match(app, /renderGroundingEvidence\("aiGroundingEvidence", result\)/);
});

test("Product save preserves Android type codes and writes optional compatibility fields", () => {
  assert.match(app, /type: productTypeCode\(category, \$\("pType"\)\.value\.trim\(\)\)/);
  assert.match(app, /productSubcategory: \$\("pType"\)\.value\.trim\(\)/);
  for (const field of ["compatibleBatteryModels", "compatibleDisplayModels", "compatiblePartModels", "compatibleCoverModels", "compatibleGlassModels"]) {
    assert.ok(app.includes('["' + field + '"'), "Missing compatibility mapping: " + field);
  }
  assert.match(app, /COMPATIBILITY_FIELDS\.map\(\(\[field, inputId\]\) => \[field, parseModelList\(\$\(inputId\)\.value\)\]\)/);
});

test("Bulk preview and Firestore save include MRP and separate compatibility lists", () => {
  assert.match(app, /data-bulk-field="originalPrice"/);
  for (const field of ["compatibleBatteryModels", "compatibleDisplayModels", "compatiblePartModels", "compatibleCoverModels", "compatibleGlassModels"]) {
    assert.ok(app.includes('data-bulk-field="' + field + '"'), "Missing bulk preview field: " + field);
    assert.ok(app.includes('["' + field + '"'), "Missing Firestore compatibility mapping: " + field);
  }
  assert.match(app, /p\.compatibility\?\.\[field\]/);
  assert.ok(app.includes('originalPrice:p.originalPrice===""||p.originalPrice==null?undefined:Number(p.originalPrice)'));
});

test("Product images use camera/gallery upload and direct Image URL without AI or Bing image search", () => {
  assert.match(html, /id="pImageUrl"/);
  assert.match(html, /id="pCameraBtn"/);
  assert.match(html, /id="pGalleryBtn"/);
  assert.match(html, /id="pCamera" type="file" accept="image\\/\\*" capture="environment"/);
  assert.match(html, /id="pImage" type="file" accept="image\\/\\*" multiple hidden/);
  assert.match(app, /\\$\\("pImageUrlAddBtn"\\)\\.onclick/);
  assert.match(app, /\\$\\("pCamera"\\)\\.addEventListener\\("change", addSelectedProductFiles\\)/);
  assert.match(app, /\\$\\("pImage"\\)\\.addEventListener\\("change", addSelectedProductFiles\\)/);
  assert.match(app, /function renderProductImagePreviews\\(\\)/);
  assert.match(app, /async function uploadProductImage\\(file, onFallback\\)/);
  assert.match(app, /return compressImageToFirestoreDataUrl\\(file\\)/);
  assert.doesNotMatch(app, /bulkWorkerEndpoint\\("ai-product-image"\\)|fetchBulkImage|generateAIProductImages/);
  assert.doesNotMatch(html, /AI Studio Gallery|Google-এ ছবি খুঁজুন|aiProductImageGenerateBtn/);
});

test("Mobile Back closes modals first, returns subpages to Dashboard and confirms exit", () => {
  assert.match(app, /history\\.pushState/);
  assert.match(app, /window\\.addEventListener\\("popstate", handleAdminPopState\\)/);
  assert.match(app, /closeVisibleAdminModal\\(\\)/);
  assert.match(app, /page\\("dashboard", \\{ fromPopState: true \\}\\)/);
  assert.match(app, /window\\.confirm\\("Admin Panel থেকে বের হতে চান\\?"\\)/);
});

test("Grounding sources and Google Search suggestions are shown safely", () => {
  assert.match(html, /id="aiGroundingEvidence"/);
  assert.match(html, /id="bulkGroundingEvidence"/);
  assert.match(app, /frame\.setAttribute\("sandbox", ""\)/);
  assert.match(app, /source\.url/);
  assert.match(app, /item\.priceBasis/);
});

test("Shared schema documents the added compatibility fields and Android-safe subcategory", () => {
  for (const field of ["compatibleBatteryModels", "compatibleDisplayModels", "compatiblePartModels", "compatibleCoverModels", "compatibleGlassModels", "productSubcategory"]) {
    assert.ok(schema.includes("`" + field + "`"), "Schema missing field: " + field);
  }
});
