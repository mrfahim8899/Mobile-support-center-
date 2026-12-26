import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("./app.js", import.meta.url), "utf8");
const schema = readFileSync(new URL("../ADMIN_PRODUCT_SCHEMA.md", import.meta.url), "utf8");
const worker = readFileSync(new URL("../cloudflare-worker/worker.js", import.meta.url), "utf8");
const appControl = readFileSync(new URL("./app-control.js", import.meta.url), "utf8");
const adminData = readFileSync(new URL("./admin-data-v3.js", import.meta.url), "utf8");
const adminDesign = readFileSync(new URL("./admin-design-v4.js", import.meta.url), "utf8");
const mainViewModel = readFileSync(new URL("../app/src/main/java/com/example/viewmodel/MainViewModel.kt", import.meta.url), "utf8");
const productDetailScreen = readFileSync(new URL("../app/src/main/java/com/example/ui/screens/ProductDetailScreen.kt", import.meta.url), "utf8");
const otaWorkflow = readFileSync(new URL("../.github/workflows/update-firestore-app-update.yml", import.meta.url), "utf8");

test("Missing product image repair scans every product, detects legacy image fields, validates category images and batch-writes safely", () => {
  assert.ok(html.includes('id="fixMissingProductImagesBtn"'));
  assert.ok(html.includes('🖼️ Fix Missing Images (সব পণ্যে অটো ছবি বসান)'));
  assert.ok(app.includes('const PRODUCT_IMAGE_FIELDS = ["imageUrl", "imageURL", "image_url", "image", "img", "thumbnailUrl", "thumbnail", "photoUrl"]'));
  assert.ok(app.includes("async function fetchAllProductsForImageFix()"));
  assert.ok(app.includes('orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }]'));
  assert.ok(app.includes("offset += page.length"));
  assert.ok(app.includes("detectPrimaryProductImageField(products)"));
  assert.ok(app.includes('data: { image: imageUrl, imageUrl, [imageField]: imageUrl, images: [imageUrl], imageSource: "auto-category", updatedAt: new Date() }'));
  assert.ok(app.includes("index += 450"));
  assert.ok(app.includes("verifyAutoProductImage(url)"));
  for (const category of ["Mobile Charger","Charging Cable","Mobile Battery","Memory Card","Earphone & Audio","Power Bank","Adapter & OTG","Screen Protector","Mobile Cover","Pen Drive & Storage","Mobile Accessories"]) {
    assert.ok(app.includes('"'+category.toLowerCase()+'"'), "Missing exact category mapping: "+category);
  }
  assert.ok(app.includes("normalizeProductCategory(category)"));
  assert.ok(app.includes("CATEGORY_PRODUCT_PHOTOS"));
  assert.ok(!app.includes("CATEGORY_IMAGE_GLYPHS"));
  assert.ok(app.includes("data: { image: imageUrl, imageUrl, [imageField]: imageUrl"));

  for (const category of ["memory", "earphone", "powerbank", "adapter", "protector", "accessories"]) assert.ok(app.includes(category));
});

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

test("Bulk editable preview lets Admin choose a phone-gallery image and saves it with the product", () => {
  assert.ok(app.includes('data-bulk-gallery="${i}"'));
  assert.ok(app.includes('data-bulk-gallery-input="${i}" type="file" accept="image/*" hidden'));
  assert.match(app, /addEventListener\("change", async event => \{\s*const input = event\.target\.closest\("\[data-bulk-gallery-input\]"\)/);
  assert.match(app, /await uploadProductImage\(file, cloudinaryError =>/);
  assert.match(app, /product\.imageSource = "admin-upload"/);
  assert.match(app, /imageSource:p\.imageSource\|\|\(p\.imageUrl\?"manual-url":"auto-category"\)/);
  assert.match(app, /p\.imageSource = p\.imageUrl \? "manual-url" : "auto-category"/);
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
  assert.ok(html.includes('id="pImageUrl"'));
  assert.ok(html.includes('id="pCameraBtn"'));
  assert.ok(html.includes('id="pGalleryBtn"'));
  assert.ok(html.includes('id="pCamera" type="file" accept="image/*" capture="environment"'));
  assert.ok(html.includes('id="pImage" type="file" accept="image/*" multiple hidden'));
  assert.ok(app.includes('$("pImageUrlAddBtn").addEventListener("click"'));
  assert.ok(app.includes('$("pCamera").addEventListener("change", addSelectedProductFiles)'));
  assert.ok(app.includes('$("pImage").addEventListener("change", addSelectedProductFiles)'));
  assert.ok(app.includes("function renderProductImagePreviews()"));
  assert.ok(app.includes("async function uploadProductImage(file, onFallback)"));
  assert.ok(app.includes("return await compressImageToFirestoreDataUrl(preparedFile)"));
  assert.ok(app.includes("const preparedFile = await prepareProductImageForUpload(file)"));
  assert.ok(!app.includes('bulkWorkerEndpoint("ai-product-image")'));
  assert.ok(!app.includes("fetchBulkImage") && !app.includes("generateAIProductImages"));
  assert.ok(!html.includes("AI Studio Gallery") && !html.includes("Google-এ ছবি খুঁজুন") && !html.includes("aiProductImageGenerateBtn"));
});

test("Mobile Back closes modals first, returns subpages to Dashboard and confirms exit", () => {
  assert.ok(app.includes("history.pushState"));
  assert.ok(app.includes('window.addEventListener("popstate", handleAdminPopState)'));
  assert.ok(app.includes("closeVisibleAdminModal()"));
  assert.ok(app.includes('page("dashboard", { fromPopState: true })'));
  assert.ok(app.includes('window.confirm("Admin Panel থেকে বের হতে চান?")'));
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


test("Product research uses Exa live web search and Groq Free AI with source evidence", () => {
  assert.ok(worker.includes("https://api.exa.ai/search"));
  assert.ok(worker.includes('type: "auto"'));
  assert.ok(worker.includes("maxAgeHours: 0"));
  assert.ok(worker.includes("https://api.groq.com/openai/v1/chat/completions"));
  assert.ok(worker.includes('model: "openai/gpt-oss-20b"'));
  assert.ok(worker.includes('response_format: { type: "json_object" }'));
  assert.ok(worker.includes("EXA_API_KEY"));
  assert.ok(worker.includes("GROQ_API_KEY"));
  assert.match(worker, /no paid fallback is configured/i);
  assert.ok(!worker.includes("generativelanguage.googleapis.com"));
  assert.ok(!worker.includes("GEMINI_API_KEY"));
});

test("Product image selection uses Cloudinary first and compressed Firestore fallback", () => {
  assert.ok(app.includes("async function uploadProductImage(file, onFallback)"));
  assert.ok(app.includes("uploadProductImage(state.selectedProductFiles[index]"));
  assert.ok(app.includes("compressImageToFirestoreDataUrl(file)"));
});

test("WhatsApp customer status messages use real line breaks", () => {
  assert.ok(app.includes('return greeting + "\\n\\nআপনার "'));
  assert.ok(!app.includes('return greeting + "\\\\n\\\\nআপনার "'));
});

test("App Control supports Rocket merchant checkout and protects empty category clicks", () => {
  assert.ok(appControl.includes('id="rocketEnabled"'));
  assert.ok(appControl.includes('id="rocketMerchantNumber"'));
  assert.ok(appControl.includes("rocketMerchantNumber:"));
  assert.ok(appControl.includes("if (!action) return;"));
  assert.ok(appControl.includes("এই Category আগে থেকেই আছে।"));
});

test("Bulk Import keeps successful product previews when individual research items fail", () => {
  assert.match(worker, /failedProducts/);
  assert.match(worker, /Product research or validation failed/);
  assert.match(app, /const failures = Array\.isArray\(result\.failedProducts\)/);
  assert.match(app, /প্রিভিউ প্রস্তুত:/);
});


test("Bulk Import uses flexible evidence-based validation and keeps missing optional fields editable", () => {
  assert.match(worker, /normalizeGroundedProduct\(grounded\.data, index \+ 1, categoryPrefix, defaultPrice, "flexible"\)/);
  assert.match(worker, /if \(!flexible && invalidOriginalPrice\)/);
  assert.match(app, /Number\(p\.suggestedPriceBDT\) > 0 \? Number\(p\.suggestedPriceBDT\) : ""/);
  assert.ok(app.includes('warranty:String(p.warranty||"").trim()'));
});

test("Product Specifications JSON popup validates and previews a JSON file before applying it", () => {
  assert.ok(html.includes('id="pSpecsJsonOpenBtn"'));
  assert.ok(html.includes('id="pSpecsJsonModal"'));
  assert.ok(html.includes('id="pSpecsJsonFile" type="file"'));
  assert.ok(html.includes('id="pSpecsJsonMode"'));
  assert.match(app, /JSON\.parse\(await file\.text\(\)\)/);
  assert.match(app, /file\.size > 1024 \* 1024/);
  assert.match(app, /flattenSpecificationJson/);
  assert.match(app, /pendingSpecificationJson/);
  assert.ok(html.includes("Specifications-এ যোগ করুন"));
  assert.match(app, /join\("\\n"\)/);
});


test("Accessories Product Database provides curated accessory and repair-part templates", () => {
  const database = JSON.parse(readFileSync(new URL("./accessories-product-database.json", import.meta.url), "utf8"));
  assert.equal(database.version, 1);
  assert.ok(database.categories.length >= 10);
  assert.ok(database.items.length >= 40);
  for (const item of database.items) {
    assert.ok(item.id && item.name && item.category && item.subCategory && item.typeCode);
    assert.ok(item.specifications && typeof item.specifications === "object");
  }
  for (const id of ["gan-65w","c-c-100","pb-20k","tws","tempered","battery","display","charging-flex"]) assert.ok(database.items.some(item => item.id === id), "Missing template: " + id);
});

test("Admin Product Form exposes the Accessories Database picker without removing existing import tools", () => {
  assert.ok(html.includes('id="accessoriesDatabaseOpenBtn"'));
  assert.ok(html.includes('id="accessoriesDatabaseModal"'));
  assert.ok(html.includes('id="accessoriesDatabaseApplyBtn"'));
  assert.ok(html.includes('href="./dummyjson-importer.html"'));
  assert.ok(html.includes('id="pSpecsJsonOpenBtn"'));
  assert.ok(app.includes('fetch("./accessories-product-database.json"'));
  assert.ok(app.includes('accessoriesDatabaseApplyBtn'));
});

test("Accessories Database applies newline-separated specifications and closes through Android back navigation", () => {
  assert.ok(app.includes('.join("\\n")'));
  assert.ok(app.includes('"accessoriesDatabaseModal", "imagePreviewModal"'));
  assert.ok(app.includes('if (modalId === "accessoriesDatabaseModal") closeAccessoriesDatabase()'));
  assert.match(app, /replacement phone battery\|repair part\|display assembly/);
});

test("Auto-image repair uses direct verified product photos and offers force overwrite for every product", () => {
  assert.ok(html.includes('id="forceOverwriteAllAutoImagesBtn"'));
  assert.ok(html.includes("Force Overwrite All Auto-Images"));
  assert.ok(app.includes("async function resolveWorkingCategoryImage(categoryKey)"));
  assert.ok(app.includes("image.naturalWidth > 0 && image.naturalHeight > 0"));
  assert.ok(app.includes("async function runProductImageRepair(forceOverwriteAll = false)"));
  assert.ok(app.includes('product.imageSource !== "admin-upload" && product.imageSource !== "manual-url"'));
  assert.ok(app.includes("(forceOverwriteAll || !productHasAnyImage(product))"));
  assert.ok(app.includes("const images = [...newImages, ...state.productImages].slice(0, 4)"));
  assert.ok(app.includes('newImages.length ? "admin-upload" : state.productImageSource'));
  assert.ok(app.includes("forceOverwriteAllAutoImages"));
  assert.ok(app.includes("unsplash\\.com"));
  assert.ok(app.includes("thumb.wikimedia.org/wikipedia/commons/thumb/"));
  assert.ok(app.includes("cdn.dummyjson.com/product-images/mobile-accessories/"));
  for (const key of ["charger","cable","battery","memory","earphone","powerbank","adapter","protector","cover","storage","accessories"]) {
    assert.ok(app.includes(key), "Missing photo mapping for "+key);
  }
});


test("Single product Add/Edit/Delete updates the bounded local Admin list without another Firestore collection read", () => {
  assert.match(app, /const existingIndex = state\.products\.findIndex\(\(product\) => String\(product\.id\) === String\(id\)\)/);
  assert.match(app, /state\.products = \[savedProduct, \.\.\.state\.products\]\.slice\(0, ADMIN_STATE_READ_LIMIT\)/);
  assert.match(app, /document\.dispatchEvent\(new CustomEvent\("msc:products-changed"\)\)/);
  assert.match(app, /state\.products = state\.products\.filter\(\(item\) => String\(item\.id\) !== String\(product\.id\)\)/);
  const saveStart = app.indexOf("async function saveProduct(event)");
  const saveEnd = app.indexOf("const stockProcessingOrders", saveStart);
  assert.ok(saveStart >= 0 && saveEnd > saveStart);
  assert.ok(!app.slice(saveStart, saveEnd).includes("listCollection("), "Product save must not trigger another collection read.");
  assert.ok(app.includes("const ADMIN_STATE_READ_LIMIT = 100;"));
});


test("Editing legacy products preserves stock stored in the stock alias", () => {
  assert.match(app, /\$\("pStock"\)\.value = Number\(product\.stockQuantity \?\? product\.stock \?\? 0\)/);
});


test("Customer management uses bounded cursor pagination, safe profile details and transparent profile-only deletion", () => {
  assert.ok(html.includes('id="loadMoreCustomersBtn"'));
  assert.ok(html.includes('id="customersLoadMoreStatus"'));
  assert.ok(html.includes("Export Loaded CSV"));
  assert.ok(app.includes('orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }]'));
  assert.ok(app.includes("async function listNextCustomersPage(cursorPath)"));
  assert.ok(app.includes('startAt: { values: [{ referenceValue: documentName }], before: false }'));
  assert.ok(app.includes("async function loadMoreCustomers()"));
  assert.ok(app.includes("function showCustomerDetails(uid)"));
  assert.ok(app.includes('$("orderDetailsTitle").textContent = "Order details";'));
  assert.ok(app.includes("state.customers = [...byId.values()]"));
  assert.ok(app.includes("records already loaded in this Admin Panel session"));
  assert.ok(app.includes("Firebase Authentication, orders, repairs and nested subcollections remain unchanged."));
});


test("Repair management paginates collection-group history on demand and shows complete booking details", () => {
  assert.ok(html.includes('id="loadMoreRepairsBtn"'));
  assert.ok(html.includes('id="repairsLoadMoreStatus"'));
  assert.ok(app.includes("async function listNextRepairOrdersPage(cursorPath)"));
  assert.ok(app.includes('from: [{ collectionId: "repairOrders", allDescendants: true }]'));
  assert.ok(app.includes('startAt: { values: [{ referenceValue: documentName }], before: false }'));
  assert.ok(app.includes("async function loadMoreRepairOrders()"));
  assert.ok(app.includes("state.repairs = [...byPath.values()]"));
  for (const field of ["repair.preferredDate", "repair.preferredTime", "repair.serviceMode", "repair.pickupAddress", "repair.paymentMethod", "repair.repairCategory", "repair.dateCreated"]) {
    assert.ok(app.includes(field), "Missing repair detail field: " + field);
  }
  for (const status of ["Diagnosing", "Ready", "Ready for Delivery", "Delivered"]) assert.ok(app.includes('"' + status + '"'), "Missing repair status: " + status);
});


test("OTA release lookup authenticates GitHub API access and tolerates release publication delay", () => {
  assert.ok(otaWorkflow.includes("GITHUB_TOKEN: ${{ github.token }}"));
  assert.ok(otaWorkflow.includes("Authorization:"));
  assert.ok(otaWorkflow.includes("process.env.GITHUB_TOKEN"));
  assert.ok(otaWorkflow.includes("releaseResponse.status !== 404"));
  assert.ok(otaWorkflow.includes("setTimeout(resolve, 5000)"));
  assert.ok(otaWorkflow.includes("contents: read"));
});


test("Reviews and questions are cursor-paginated and admins can reply to questions in the customer app", () => {
  assert.ok(html.includes('id="loadMoreReviewsBtn"'));
  assert.ok(html.includes('id="loadMoreQuestionsBtn"'));
  assert.ok(html.includes("<th>Rating / Answer</th>"));
  assert.ok(app.includes('["repairOrders", "reviews", "questions"].includes(collectionId)'));
  assert.ok(app.includes("async function listNextFeedbackPage(collectionId, cursorPath)"));
  assert.ok(app.includes("async function loadMoreFeedback(collectionId)"));
  assert.ok(app.includes("function showFeedbackReply(path)"));
  assert.ok(app.includes("async function saveFeedbackReply()"));
  assert.ok(app.includes("answer, answeredAt, answeredBy: state.user.uid"));
  assert.ok(mainViewModel.includes('"answer" to (doc.getString("answer") ?: "")'));
  assert.ok(productDetailScreen.includes('question["answer"]?.toString().orEmpty()'));
  assert.ok(productDetailScreen.includes('"A: $answer"'));
});


test("Dashboard revenue, chart and stock panels share one bounded Firestore snapshot", () => {
  assert.ok(adminData.includes("async function startProductRevenueSync()"));
  assert.ok(adminData.includes('orderBy("createdAt", "desc")'));
  assert.ok(adminData.includes('collection(db, "products")'));
  assert.ok(adminData.includes("function publishDashboardSnapshot(limited = false)"));
  assert.ok(adminData.includes('window.dispatchEvent(new CustomEvent("msc:dashboard-snapshot"'));
  assert.ok(adminData.includes('createdAt: new Date()'));
  assert.ok(adminData.includes('revenuePosSales = [{ total: saleTotal, status: "Completed", createdAt: new Date() }, ...revenuePosSales].slice(0, ADMIN_READ_PAGE_SIZE);'));
  assert.ok(adminDesign.includes('window.addEventListener("msc:dashboard-snapshot"'));
  assert.ok(adminDesign.includes("window.__MSC_DASHBOARD_SNAPSHOT__"));
  assert.ok(adminDesign.includes('window.removeEventListener("msc:v4-stock-threshold"'));
  assert.ok(adminData.includes("revenueRefreshQueued"));
  assert.ok(!adminDesign.includes('getDocs(query(collection(db, "orders")'));
  assert.ok(!adminDesign.includes('getDocs(query(collection(db, "posSales")'));
  assert.ok(!adminDesign.includes('getDocs(query(collection(db, "products")'));
});


test("Direct JSON Array Upload accepts 5–100 products, previews editable fields and publishes only after Add All", () => {
  assert.match(app, /parsed\.length < 5 \|\| parsed\.length > 100/);
  assert.ok(app.includes('status.textContent = products.length + "টি পণ্যের প্রিভিউ তৈরি হয়েছে।'));
  assert.ok(app.includes('data-bulk-field="imageUrl"'));
  assert.ok(app.includes('data-bulk-image-preview'));
  assert.ok(app.includes('const startId = await getNextProductId();'));
  assert.ok(app.includes('productStatus:"published"'));
  assert.ok(app.includes('document.dispatchEvent(new CustomEvent("msc:products-changed"))'));
  assert.ok(html.includes("Direct JSON Array Upload (5–100 Products)"));
  assert.ok(html.includes("Add All Products to App & Website"));
});


test("Bulk JSON preview and product rendering resolve fallback images through the existing category image map", () => {
  assert.match(app, /function categoryImageUrl\(category\)/);
  assert.match(app, /const resolvedCategory = resolveCategoryImage\(category\)/);
  assert.match(app, /CATEGORY_PRODUCT_PHOTOS\[resolvedCategory\?\.key\]\?\.\[0\]/);
  assert.ok(app.includes("imageUrl: product.imageUrl || categoryImageUrl(product.category)"));
  assert.ok(app.includes("[categoryImageUrl(p.category)].filter(Boolean)"));
  assert.ok(app.includes("product.imageUrl || categoryImageUrl(product.category)"));
});
