import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getFirestore, collection, collectionGroup, onSnapshot, doc, runTransaction, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { initAppControl } from "./app-control.js";

const sharedConfig = await fetch("./firebase-config.json").then((response) => {
  if (!response.ok) throw new Error("Shared Firebase config could not be loaded.");
  return response.json();
});
const config = sharedConfig.firebaseConfig;
const databaseId = sharedConfig.firestoreDatabaseId;
const app = initializeApp(config);
const auth = getAuth(app);
const realtimeDb = getFirestore(app, databaseId);
const documentsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
const ADMIN_STATE_READ_LIMIT = 20;
const $ = (id) => document.getElementById(id);

const CLOUDINARY_UPLOAD_URL = "https://api.cloudinary.com/v1_1/dxzz341hj/image/upload";
const CLOUDINARY_UPLOAD_PRESET = "msc_unsigned";
const FIRESTORE_IMAGE_DATA_URL_LIMIT = 170 * 1024;
const MAX_PRODUCT_IMAGE_FILE_BYTES = 15 * 1024 * 1024;
const MAX_CLOUDINARY_IMAGE_BYTES = 4.5 * 1024 * 1024;

function isSupportedProductImageFile(file) {
  if (!file) return false;
  if (String(file.type || "").toLowerCase().startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(String(file.name || ""));
}

async function prepareProductImageForUpload(file) {
  if (!isSupportedProductImageFile(file)) throw new Error("Gallery থেকে একটি বৈধ ছবি নির্বাচন করুন।");
  if (file.size > MAX_PRODUCT_IMAGE_FILE_BYTES) throw new Error("ছবির আকার ১৫ MB-এর বেশি। ছোট ছবি নির্বাচন করুন।");
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const maxDimension = 1800;
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("এই ব্রাউজারে ছবি প্রস্তুত করা যাচ্ছে না।");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.82, 0.76, 0.68, 0.58]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= MAX_CLOUDINARY_IMAGE_BYTES) {
          const baseName = String(file.name || "product-image").replace(/\.[^.]+$/, "") || "product-image";
          return new File([blob], baseName + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
        }
      }
      throw new Error("ছবিটি ৪.৫ MB-এর মধ্যে কমপ্রেস করা যায়নি।");
    } finally {
      bitmap.close?.();
    }
  } catch (error) {
    if (error?.message?.includes("কমপ্রেস") || error?.message?.includes("প্রস্তুত")) throw error;
    return file;
  }
}

async function uploadImageToCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  const response = await fetch(CLOUDINARY_UPLOAD_URL, { method: "POST", body: formData });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error?.message || `Cloudinary upload failed (HTTP ${response.status}).`);
  }
  if (!payload.secure_url || !payload.secure_url.startsWith("https://")) {
    throw new Error("Cloudinary did not return a valid secure image URL.");
  }
  return payload.secure_url;
}

async function compressImageToFirestoreDataUrl(file) {
  if (!file.type.startsWith("image/")) throw new Error("Selected file is not an image.");
  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = 960;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser cannot compress the selected image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.72, 0.62, 0.52, 0.42, 0.32, 0.24]) {
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (new Blob([dataUrl]).size <= FIRESTORE_IMAGE_DATA_URL_LIMIT) return dataUrl;
    }
    throw new Error("Compressed image is still too large for a safe Firestore document. Choose a smaller image.");
  } finally {
    bitmap.close?.();
  }
}

async function uploadProductImage(file, onFallback) {
  const preparedFile = await prepareProductImageForUpload(file);
  try {
    return await uploadImageToCloudinary(preparedFile);
  } catch (cloudinaryError) {
    onFallback?.(cloudinaryError);
    try {
      return await compressImageToFirestoreDataUrl(preparedFile);
    } catch (fallbackError) {
      throw new Error("ছবি আপলোড হয়নি। Cloudinary: " + (cloudinaryError?.message || "ব্যর্থ") + "। বিকল্প সংরক্ষণ: " + (fallbackError?.message || "ব্যর্থ"));
    }
  }
}


function msg(message, error = false) {
  const element = $("globalStatus");
  if (element) {
    element.textContent = message || "";
    element.style.color = error ? "#ff8585" : "";
  }
  const text = String(message || "");
  if (error) {
    window.showAdminToast?.(text, "danger");
  } else if (/saved|deleted|updated|verified|rejected|সেভ|সংরক্ষিত|মুছে|আপডেট|যাচাই|যোগ করা হয়েছে/i.test(text)) {
    const type = /deleted|delete|মুছে/i.test(text) ? "danger" : /updated|verified|rejected|আপডেট|যাচাই/i.test(text) ? "update" : "success";
    window.showAdminToast?.(text, type);
  }
}

const COMPATIBILITY_FIELDS = [
  ["compatibleBatteryModels", "pCompatibleBattery"],
  ["compatibleDisplayModels", "pCompatibleDisplay"],
  ["compatiblePartModels", "pCompatibleParts"],
  ["compatibleCoverModels", "pCompatibleCover"],
  ["compatibleGlassModels", "pCompatibleGlass"],
];

function parseModelList(value) {
  return (Array.isArray(value) ? value : String(value || "").split(","))
    .map(item => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 80);
}

function productTypeCode(category, subcategory) {
  const label = String(category || "") + " " + String(subcategory || "");
  if (/earbud|tws|headphone|neckband|headset|audio/i.test(label)) return /speaker|mic|microphone/i.test(label) ? "spk" : "bud";
  if (/replacement phone battery|repair part|display assembly|charging flex|power management ic|charging ic/i.test(label)) return "std";
  if (/charger|charging adapter|power adapter/i.test(label)) return "chg";
  if (/cable|wire/i.test(label)) return "cab";
  if (/power bank|battery|batt\b/i.test(label)) return "pb";
  if (/cover|case|tempered glass|screen protector/i.test(label)) return "cas";
  if (/watch|wearable/i.test(label)) return "wat";
  return "std";
}

const CATEGORY_IMAGE_MAP = {
  "mobile charger": { key: "charger", label: "Mobile Charger" },
  "charging cable": { key: "cable", label: "Charging Cable" },
  "mobile battery": { key: "battery", label: "Mobile Battery" },
  "memory card": { key: "memory", label: "Memory Card" },
  "earphone & audio": { key: "earphone", label: "Earphone & Audio" },
  "power bank": { key: "powerbank", label: "Power Bank" },
  "adapter & otg": { key: "adapter", label: "Adapter & OTG" },
  "screen protector": { key: "protector", label: "Screen Protector" },
  "mobile cover": { key: "cover", label: "Mobile Cover" },
  "pen drive & storage": { key: "storage", label: "Pen Drive & Storage" },
  "mobile accessories": { key: "accessories", label: "Mobile Accessories" }
};

function normalizeProductCategory(category) {
  return String(category || "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function resolveCategoryImage(category) {
  const normalized = normalizeProductCategory(category);
  if (CATEGORY_IMAGE_MAP[normalized]) return CATEGORY_IMAGE_MAP[normalized];
  const fallbackRules = [
    [/power\s*bank|powerbank/, "powerbank"],
    [/charger/, "charger"],
    [/cable|wire/, "cable"],
    [/battery|batt\b/, "battery"],
    [/memory|sd\s*card/, "memory"],
    [/earphone|headphone|earbud|audio|neckband|speaker/, "earphone"],
    [/otg|adapter|connector/, "adapter"],
    [/glass|screen\s*protector|tempered/, "protector"],
    [/cover|case/, "cover"],
    [/pen\s*drive|flash\s*drive|storage|usb\s*drive/, "storage"],
    [/accessor|mobile\s*accessories/, "accessories"]
  ];
  const match = fallbackRules.find(([pattern]) => pattern.test(normalized));
  const key = match?.[1] || "accessories";
  return Object.values(CATEGORY_IMAGE_MAP).find(item => item.key === key) || CATEGORY_IMAGE_MAP["mobile accessories"];
}

const CATEGORY_PRODUCT_PHOTOS = {
  charger: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Black_USB_Phone_Charger.jpg/960px-Black_USB_Phone_Charger.jpg",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-iphone-charger/1.webp"
  ],
  cable: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Pink_USB_Cable.jpg/960px-Pink_USB_Cable.jpg"
  ],
  battery: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Samsung_mobile_phone_battery.JPG/960px-Samsung_mobile_phone_battery.JPG",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-magsafe-battery-pack/1.webp"
  ],
  memory: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/SD_Card.jpg/960px-SD_Card.jpg"
  ],
  earphone: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/AirPodsEarbuds.jpg/960px-AirPodsEarbuds.jpg",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/beats-flex-wireless-earphones/1.webp"
  ],
  powerbank: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Power_Bank.jpg/960px-Power_Bank.jpg",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-magsafe-battery-pack/1.webp"
  ],
  adapter: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/USB-OTG-Adapters.jpg/960px-USB-OTG-Adapters.jpg"
  ],
  protector: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Samsung_Galaxy_A04e_front_with_screen_protector.jpg/500px-Samsung_Galaxy_A04e_front_with_screen_protector.jpg"
  ],
  cover: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Phone_case.jpg/500px-Phone_case.jpg",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/iphone-12-silicone-case-with-magsafe-plum/1.webp"
  ],
  storage: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/USB_flash_drive2.jpg/960px-USB_flash_drive2.jpg"
  ],
  accessories: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/USB-OTG-Adapters.jpg/960px-USB-OTG-Adapters.jpg",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/1.webp"
  ]
};

function categoryImageUrl(category) {
  const resolvedCategory = resolveCategoryImage(category);
  return CATEGORY_PRODUCT_PHOTOS[resolvedCategory?.key]?.[0] ||
    CATEGORY_PRODUCT_PHOTOS.accessories?.[0] || "";
}

const PRODUCT_IMAGE_FIELDS = ["imageUrl", "imageURL", "image_url", "image", "img", "thumbnailUrl", "thumbnail", "photoUrl"];

function hasProductImage(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const imageUrl = value.trim();
  if (/^data:image\/svg\+xml/i.test(imageUrl)) return false;
  if (/^https:\/\//i.test(imageUrl)) {
    try {
      if (/(^|\.)unsplash\.com$/i.test(new URL(imageUrl).hostname)) return false;
    } catch {
      return false;
    }
    return true;
  }
  return /^data:image\/(?!svg\+xml)/i.test(imageUrl);
}

function productHasAnyImage(product) {
  return PRODUCT_IMAGE_FIELDS.some(field => hasProductImage(product[field])) ||
    ["imageUrls", "gallery", "photos", "productImages"].some(field => Array.isArray(product[field]) && product[field].some(hasProductImage)) ||
    (Array.isArray(product.images) && product.images.some(hasProductImage));
}

function detectPrimaryProductImageField(products) {
  const counts = PRODUCT_IMAGE_FIELDS.map(field => ({
    field,
    count: products.filter(product => Object.prototype.hasOwnProperty.call(product, field)).length
  }));
  return counts.sort((a, b) => b.count - a.count)[0]?.count ? counts.sort((a, b) => b.count - a.count)[0].field : "imageUrl";
}

function resolveProductImageField(product, fallbackField) {
  return PRODUCT_IMAGE_FIELDS.find(field => Object.prototype.hasOwnProperty.call(product, field)) || fallbackField || "imageUrl";
}

function verifyAutoProductImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timeout = setTimeout(() => {
      image.src = "";
      reject(new Error("Image server timeout"));
    }, 15000);
    image.onload = () => {
      clearTimeout(timeout);
      if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(url);
      else reject(new Error("Image has no usable dimensions"));
    };
    image.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("Image URL failed to load in this browser"));
    };
    image.src = url;
  });
}

async function resolveWorkingCategoryImage(categoryKey) {
  const candidates = CATEGORY_PRODUCT_PHOTOS[categoryKey] || CATEGORY_PRODUCT_PHOTOS.accessories;
  const errors = [];
  for (const url of candidates) {
    try {
      return await verifyAutoProductImage(url);
    } catch (error) {
      errors.push(error.message || "Image failed");
    }
  }
  throw new Error(errors.join("; ") || "No working product photo URL is configured");
}

async function fetchAllProductsForImageFix() {
  const pageSize = 100;
  const products = [];
  let offset = 0;
  while (true) {
    const response = await firestoreRequest(":runQuery", {
      method: "POST",
      body: {
        structuredQuery: {
          from: [{ collectionId: "products" }],
          orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
          limit: pageSize,
          ...(offset ? { offset } : {})
        }
      }
    });
    const page = (response || []).filter(item => item.document).map(item => documentFromRest(item.document));
    products.push(...page);
    if (page.length < pageSize) break;
    offset += page.length;
  }
  return products;
}

async function runProductImageRepair(forceOverwriteAll = false) {
  const button = $("fixMissingProductImagesBtn");
  const forceButton = $("forceOverwriteAllAutoImagesBtn");
  const status = $("autoImageFixStatus");
  if (button?.disabled || forceButton?.disabled) return;
  [button, forceButton].filter(Boolean).forEach(item => { item.disabled = true; });
  if (button) button.textContent = "ছবি যাচাই ও সংরক্ষণ হচ্ছে…";
  if (forceButton) forceButton.textContent = "সব পণ্যের ছবি বদলানো হচ্ছে…";
  if (status) status.textContent = "Firestore-এর সব পণ্য যাচাই করা হচ্ছে…";
  try {
    const products = await fetchAllProductsForImageFix();
    // Auto-image repair must never replace a photo deliberately uploaded by the Admin.
    const targets = products.filter(product => product.imageSource !== "admin-upload" && product.imageSource !== "manual-url" &&
      (forceOverwriteAll || !productHasAnyImage(product)));
    if (!targets.length) {
      if (status) status.textContent = "সব " + products.length + "টি পণ্যে ছবি আছে; পরিবর্তন প্রয়োজন নেই।";
      msg("কোনো অনুপস্থিত বা placeholder ছবি পাওয়া যায়নি।");
      return;
    }

    const primaryField = detectPrimaryProductImageField(products);
    const urlByCategory = new Map();
    const skipped = [];
    for (const product of targets) {
      const category = String(product.category || "Mobile Accessories").trim() || "Mobile Accessories";
      const imageCategory = resolveCategoryImage(category);
      if (urlByCategory.has(imageCategory.key) || skipped.includes(imageCategory.key)) continue;
      try {
        urlByCategory.set(imageCategory.key, await resolveWorkingCategoryImage(imageCategory.key));
      } catch (error) {
        skipped.push(imageCategory.key);
      }
    }

    const updates = targets.flatMap(product => {
      const category = String(product.category || "Mobile Accessories").trim() || "Mobile Accessories";
      const imageCategory = resolveCategoryImage(category);
      const imageUrl = urlByCategory.get(imageCategory.key);
      if (!imageUrl) return [];
      const imageField = resolveProductImageField(product, primaryField);
      return [{
        path: product.ref.path,
        data: { image: imageUrl, imageUrl, [imageField]: imageUrl, images: [imageUrl], imageSource: "auto-category", updatedAt: new Date() }
      }];
    });

    for (let index = 0; index < updates.length; index += 450) {
      await commitDocumentUpdates(updates.slice(index, index + 450));
      if (status) status.textContent = "সংরক্ষিত: " + Math.min(index + 450, updates.length) + "/" + updates.length;
    }

    const updatedByPath = new Map(updates.map(entry => [entry.path, entry.data]));
    state.products.forEach(product => {
      const data = updatedByPath.get(product.ref?.path || ("products/" + product.id));
      if (data) Object.assign(product, data);
    });
    render();
    document.dispatchEvent(new CustomEvent("msc:products-changed"));
    const skippedText = skipped.length ? " ছবি লোড হয়নি: " + skipped.join(", ") : "";
    const modeText = forceOverwriteAll ? "সব পণ্যের" : "অনুপস্থিত/placeholder ছবির";
    if (status) status.textContent = "সম্পন্ন: " + updates.length + "/" + targets.length + "টি " + modeText + " ছবি আপডেট হয়েছে।" + skippedText;
    msg(updates.length + "টি পণ্যে যাচাইকৃত ছবি সংরক্ষণ হয়েছে।" + (skipped.length ? " কিছু ক্যাটাগরি বাদ গেছে।" : ""));
  } catch (error) {
    if (status) status.textContent = "ব্যর্থ: " + (error.message || "Unknown error");
    msg("Product image repair failed: " + (error.message || "Unknown error"), true);
  } finally {
    if (button) { button.disabled = false; button.textContent = "🖼️ Fix Missing Images (সব পণ্যে অটো ছবি বসান)"; }
    if (forceButton) { forceButton.disabled = false; forceButton.textContent = "⚡ Force Overwrite All Auto-Images (সব পণ্যের ছবি বদলান)"; }
  }
}

async function fixMissingProductImages() {
  return runProductImageRepair(false);
}

async function forceOverwriteAllAutoImages() {
  return runProductImageRepair(true);
}

function renderGroundingEvidence(targetId, result) {
  const host = $(targetId);
  if (!host) return;
  host.replaceChildren();
  const sources = Array.isArray(result?.sources) ? result.sources : [];
  const queries = Array.isArray(result?.searchQueries) ? result.searchQueries : [];
  if (!sources.length && !queries.length && !result?.searchSuggestions) return;
  const heading = document.createElement("strong");
  heading.textContent = "Google Search evidence";
  host.append(heading);
  const priceItems = result?.product
    ? [result.product]
    : (Array.isArray(result?.products) ? result.products : []);
  if (priceItems.some(item => item?.priceBasis)) {
    const priceList = document.createElement("ul");
    priceItems.filter(item => item?.priceBasis).slice(0, 25).forEach(item => {
      const line = document.createElement("li");
      line.textContent = (item.name || item.model || "Product") + " — " + String(item.priceBasis);
      priceList.append(line);
    });
    const priceHeading = document.createElement("strong");
    priceHeading.textContent = "Bangladesh price basis";
    host.append(priceHeading, priceList);
  }
  if (result?.searchSuggestions) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Google Search suggestions";
    const frame = document.createElement("iframe");
    frame.title = "Google Search suggestions";
    frame.setAttribute("sandbox", "");
    frame.referrerPolicy = "no-referrer";
    frame.srcdoc = String(result.searchSuggestions);
    frame.style.width = "100%";
    frame.style.minHeight = "54px";
    frame.style.border = "0";
    frame.style.background = "#fff";
    details.append(summary, frame);
    host.append(details);
  }
  if (queries.length) {
    const queryDetails = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Search queries (" + queries.length + ")";
    const list = document.createElement("ul");
    queries.slice(0, 12).forEach(query => {
      const item = document.createElement("li");
      item.textContent = String(query);
      list.append(item);
    });
    queryDetails.append(summary, list);
    host.append(queryDetails);
  }
  if (sources.length) {
    const list = document.createElement("ul");
    sources.slice(0, 12).forEach(source => {
      try {
        const url = new URL(source.url);
        if (!["http:", "https:"].includes(url.protocol)) return;
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = String(source.title || url.hostname);
        item.append(link);
        list.append(item);
      } catch {}
    });
    host.append(list);
  }
}

const state = {
  user: null,
  products: [],
  productsCursor: null,
  productsHasMore: false,
  productsLoadingMore: false,
  orders: [],
  ordersCursor: null,
  ordersHasMore: false,
  ordersLoadingMore: false,
  orderFilter: "unchecked",
  repairFilter: "unchecked",
  cleanupInProgress: false,
  cleanupCompleted: false,
  customers: [],
  customersCursor: null,
  customersHasMore: false,
  customersLoadingMore: false,
  repairs: [],
  repairsCursor: null,
  repairsHasMore: false,
  repairsLoadingMore: false,
  reviews: [],
  reviewsCursor: null,
  reviewsHasMore: false,
  reviewsLoadingMore: false,
  questions: [],
  questionsCursor: null,
  questionsHasMore: false,
  questionsLoadingMore: false,
  readErrors: {},
  readStatus: {},
  unsubs: [],
  imageUrl: "",
  productImages: [],
  productImageSource: "",
  selectedProductFiles: [],
  lang: localStorage.getItem("msc-lang") || "en",
  theme: localStorage.getItem("msc-theme") || "dark",
};

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

const dict = {
  en: {
    name: "Product Name", brand: "Brand", sku: "Model / SKU", warranty: "Warranty", price: "Price (৳)",
    originalPrice: "Regular / MRP Price (৳)", category: "Category", type: "Type / Sub-category", badge: "Badge",
    colors: "Colors", description: "Description (English)", specifications: "Specifications", image: "Product image",
    save: "Save product", cancel: "Cancel", newProduct: "Add product", paymentWarning: "Verify the bKash/Nagad/Rocket Transaction ID in the merchant account before marking it Verified.",
    recentOrders: "Recent orders", dashboard: "Dashboard", products: "Products", orders: "Orders & Payments",
    repairs: "Repair bookings", customers: "Customers", feedback: "Reviews & Questions", settings: "Settings",
    welcome: "Admin sign in", signIn: "Sign in", loginHint: "Use an admin account with trusted admin claim.",
    theme: "Light / Dark", refresh: "Refresh", logout: "Sign out", forgotPassword: "Forgot password?", resetSent: "Password reset email sent. Check your inbox and spam folder.", enterEmail: "Enter your admin email address first.", invalidCredential: "Email or password is incorrect. Use Forgot password? to reset it.", resetFailed: "Could not send password reset email: ",
  },
  bn: {
    name: "প্রোডাক্টের নাম", brand: "ব্র্যান্ড", sku: "মডেল / SKU", warranty: "ওয়ারেন্টি", price: "দাম (৳)",
    originalPrice: "নিয়মিত / MRP মূল্য (৳)", category: "ক্যাটাগরি", type: "টাইপ / সাব-ক্যাটাগরি", badge: "ব্যাজ",
    colors: "রং", description: "বিবরণ (English)", specifications: "স্পেসিফিকেশন", image: "প্রোডাক্টের ছবি",
    save: "প্রোডাক্ট সংরক্ষণ", cancel: "বাতিল", newProduct: "প্রোডাক্ট যোগ করুন",
    paymentWarning: "Verified করার আগে Merchant Account-এ Transaction ID যাচাই করুন।",
    recentOrders: "সাম্প্রতিক অর্ডার", dashboard: "ড্যাশবোর্ড", products: "প্রোডাক্ট",
    orders: "অর্ডার ও পেমেন্ট", repairs: "রিপেয়ার বুকিং", customers: "কাস্টমার",
    feedback: "রিভিউ ও প্রশ্ন", settings: "সেটিংস", welcome: "অ্যাডমিন লগইন",
    signIn: "লগইন", loginHint: "admin claim যুক্ত অ্যাকাউন্ট ব্যবহার করুন।",
    theme: "লাইট / ডার্ক", refresh: "রিফ্রেশ", logout: "লগআউট", forgotPassword: "পাসওয়ার্ড ভুলে গেছেন?", resetSent: "পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে। Inbox ও Spam দেখুন।", enterEmail: "আগে আপনার অ্যাডমিন ইমেইল লিখুন।", invalidCredential: "ইমেইল অথবা পাসওয়ার্ড ভুল। Forgot password? দিয়ে রিসেট করুন।", resetFailed: "পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি: ",
  },
};

function prefs() {
  document.body.classList.toggle("light", state.theme === "light");
  $("languageSelect").value = state.lang;
  $("appearanceSelect").value = state.theme;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const translated = dict[state.lang][element.dataset.i18n];
    if (translated) element.textContent = translated;
  });
  $("langBtn").textContent = state.lang === "en" ? "বাংলা" : "English";
}

let currentAdminPage = "dashboard";
let adminHistoryReady = false;

function page(name, options = {}) {
  const target = $(name + "Page");
  if (!target) return;
  if (adminHistoryReady && !options.fromPopState && name !== currentAdminPage) history.pushState({ mscAdmin: true, page: name, modal: null, root: false }, "", location.href);
  currentAdminPage = name;
  document.querySelectorAll(".page").forEach((element) => element.classList.add("hidden"));
  target.classList.remove("hidden");
  document.querySelectorAll("#nav button, #mobileBottomNav button").forEach((element) => element.classList.toggle("active", element.dataset.page === name));
}

function initializeAdminHistory() {
  if (adminHistoryReady) return;
  history.replaceState({ mscAdmin: true, page: "dashboard", modal: null, root: true }, "", location.href);
  history.pushState({ mscAdmin: true, page: "dashboard", modal: null, root: false, guard: true }, "", location.href);
  window.addEventListener("popstate", handleAdminPopState);
  adminHistoryReady = true;
}
function pushAdminModalState(modalId) {
  if (adminHistoryReady && history.state?.modal !== modalId) history.pushState({ mscAdmin: true, page: currentAdminPage, modal: modalId, root: false }, "", location.href);
}
function clearAdminModalState(modalId) {
  if (history.state?.mscAdmin && history.state.modal === modalId) history.replaceState({ ...history.state, modal: null }, "", location.href);
}
function openAdminModal(modalId) {
  const modal = $(modalId);
  if (!modal || !modal.classList.contains("hidden")) return;
  pushAdminModalState(modalId);
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}
function closeBulkImporter() {
  const modal = $("smartBulkImportModal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  clearAdminModalState("smartBulkImportModal");
}
function closeRepairDetails() {
  const modal = $("repairDetailsModal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  modal.dataset.repairPath = "";
  clearAdminModalState("repairDetailsModal");
}
function closeVisibleAdminModal() {
  const modalId = ["productFullJsonModal", "accessoriesDatabaseModal", "imagePreviewModal", "orderDetailsModal", "repairDetailsModal", "smartBulkImportModal"].find(id => $(id) && !$(id).classList.contains("hidden"));
  if (!modalId) return false;
  if (modalId === "productFullJsonModal") closeProductFullJsonModal();
  else if (modalId === "accessoriesDatabaseModal") closeAccessoriesDatabase();
  else if (modalId === "imagePreviewModal") closeImagePreview();
  else if (modalId === "orderDetailsModal") closeOrderDetails();
  else if (modalId === "repairDetailsModal") closeRepairDetails();
  else closeBulkImporter();
  return true;
}
function handleAdminPopState(event) {
  if (closeVisibleAdminModal()) {
    if (event.state?.mscAdmin && event.state.page) page(event.state.page, { fromPopState: true });
    return;
  }
  if (event.state?.mscAdmin && event.state.root) {
    if (!window.confirm("Admin Panel থেকে বের হতে চান?")) history.pushState({ mscAdmin: true, page: "dashboard", modal: null, root: false, guard: true }, "", location.href);
    else { window.removeEventListener("popstate", handleAdminPopState); history.back(); }
    return;
  }
  if (currentAdminPage !== "dashboard") {
    page("dashboard", { fromPopState: true });
    history.replaceState({ mscAdmin: true, page: "dashboard", modal: null, root: false, guard: true }, "", location.href);
    return;
  }
  if (!window.confirm("Admin Panel থেকে বের হতে চান?")) history.pushState({ mscAdmin: true, page: "dashboard", modal: null, root: false, guard: true }, "", location.href);
  else { window.removeEventListener("popstate", handleAdminPopState); history.back(); }
}

function decodeValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return new Date(value.timestampValue);
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  if ("referenceValue" in value) return value.referenceValue;
  return null;
}

function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

function encodeValue(value) {
  if (value === null) return { nullValue: "NULL_VALUE" };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object") {
    return { mapValue: { fields: encodeFields(value) } };
  }
  throw new Error("Unsupported Firestore value.");
}

function encodeFields(data) {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, encodeValue(value)])
  );
}

function documentFromRest(document) {
  const marker = "/documents/";
  const path = document.name.slice(document.name.indexOf(marker) + marker.length);
  return { id: path.split("/").at(-1), ref: { path }, ...decodeFields(document.fields || {}) };
}

async function firestoreRequest(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const token = await user.getIdToken();
  const url = new URL(path.startsWith(":") ? `${documentsUrl}${path}` : `${documentsUrl}/${path}`);
  for (const [key, value] of Object.entries(options.params || {})) {
    if (Array.isArray(value)) value.forEach((item) => url.searchParams.append(key, item));
    else if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok) {
    let message = `Firestore request failed (${response.status}).`;
    try {
      const error = await response.json();
      message = error.error?.message || message;
    } catch {}
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function listCollection(collectionName) {
  // Use the same authenticated query endpoint as collection-group reads.
  // This avoids the separate listDocuments endpoint and keeps all dashboard
  // collection reads on one Firestore Security Rules evaluation path.
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        ...(collectionName === "users" ? {
          orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        } : collectionName === "orders" ? {
          orderBy: [
            { field: { fieldPath: "createdAt" }, direction: "DESCENDING" },
            { field: { fieldPath: "__name__" }, direction: "DESCENDING" },
          ],
        } : collectionName === "products" ? {
          orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        } : {}),
        limit: collectionName === "products" ? ADMIN_STATE_READ_LIMIT + 1 : ADMIN_STATE_READ_LIMIT,
      },
    },
  });
  return (response || [])
    .filter((item) => item.document)
    .map((item) => documentFromRest(item.document));
}

async function listNextProductsPage(cursorPath) {
  if (!cursorPath) return { rows: [], hasMore: false };
  const documentName = documentsUrl.replace(/^https:\/\/firestore.googleapis.com\/v1\//, "") + "/" + cursorPath;
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "products" }],
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        startAt: { values: [{ referenceValue: documentName }], before: false },
        limit: ADMIN_STATE_READ_LIMIT + 2,
      },
    },
  });
  const raw = (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
  const rows = raw.filter((item) => item.id !== cursorPath.split("/").at(-1));
  return { rows: rows.slice(0, ADMIN_STATE_READ_LIMIT), hasMore: rows.length > ADMIN_STATE_READ_LIMIT };
}

async function listNextOrdersPage(cursorOrder) {
  if (!cursorOrder?.createdAt || !cursorOrder?.ref?.path) return { rows: [], hasMore: false };
  const documentName = documentsUrl.replace(/^https:\/\/firestore.googleapis.com\/v1\//, "") + "/" + cursorOrder.ref.path;
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "orders" }],
        orderBy: [
          { field: { fieldPath: "createdAt" }, direction: "DESCENDING" },
          { field: { fieldPath: "__name__" }, direction: "DESCENDING" },
        ],
        startAt: {
          values: [
            { timestampValue: cursorOrder.createdAt.toISOString() },
            { referenceValue: documentName },
          ],
          before: false,
        },
        limit: ADMIN_STATE_READ_LIMIT + 1,
      },
    },
  });
  const raw = (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
  const rows = raw.filter((item) => item.id !== cursorOrder.id);
  return { rows: rows.slice(0, ADMIN_STATE_READ_LIMIT), hasMore: raw.length >= ADMIN_STATE_READ_LIMIT + 1 };
}

async function listNextCustomersPage(cursorPath) {
  if (!cursorPath) return [];
  const documentName = documentsUrl.replace(/^https:\/\/firestore.googleapis.com\/v1\//, "") + "/" + cursorPath;
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "users" }],
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        startAt: { values: [{ referenceValue: documentName }], before: false },
        limit: ADMIN_STATE_READ_LIMIT,
      },
    },
  });
  return (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
}

async function listCollectionGroup(collectionId) {
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId, allDescendants: true }],
        ...(["repairOrders", "reviews", "questions"].includes(collectionId) ? {
          orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        } : {}),
        limit: ADMIN_STATE_READ_LIMIT,
      },
    },
  });
  return (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
}

async function listNextRepairOrdersPage(cursorPath) {
  if (!cursorPath) return [];
  const documentName = documentsUrl.replace(/^https:\/\/firestore.googleapis.com\/v1\//, "") + "/" + cursorPath;
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "repairOrders", allDescendants: true }],
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        startAt: { values: [{ referenceValue: documentName }], before: false },
        limit: ADMIN_STATE_READ_LIMIT,
      },
    },
  });
  return (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
}

async function listNextFeedbackPage(collectionId, cursorPath) {
  if (!cursorPath || !["reviews", "questions"].includes(collectionId)) return [];
  const documentName = documentsUrl.replace(/^https:\/\/firestore.googleapis.com\/v1\//, "") + "/" + cursorPath;
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId, allDescendants: true }],
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        startAt: { values: [{ referenceValue: documentName }], before: false },
        limit: ADMIN_STATE_READ_LIMIT,
      },
    },
  });
  return (response || []).filter((item) => item.document).map((item) => documentFromRest(item.document));
}

async function patchDocument(path, data) {
  const fieldPaths = Object.keys(data);
  if (!fieldPaths.length) return;
  const fields = encodeFields(data);
  return firestoreRequest(path, {
    method: "PATCH",
    params: { "updateMask.fieldPaths": fieldPaths },
    body: { fields },
  });
}

async function commitDocumentUpdates(entries, productCategories = []) {
  const writes = entries.map(({ path, data, createOnly = false, mustExist = false }) => ({
    update: { name: documentsUrl.replace("https://firestore.googleapis.com/v1/", "") + "/" + path, fields: encodeFields(data) },
    updateMask: { fieldPaths: Object.keys(data) },
    ...(createOnly ? { currentDocument: { exists: false } } : {}),
    ...(mustExist ? { currentDocument: { exists: true } } : {}),
  }));
  // Register each newly used product category in the existing remote App Control
  // settings document in the same Firestore commit. Array-union avoids an extra
  // read and prevents duplicate identical category objects.
  const categories = [...new Map(productCategories
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .map((name) => [name.toLocaleLowerCase(), name])).values()];
  if (categories.length) {
    writes.push({
      transform: {
        document: documentsUrl.replace("https://firestore.googleapis.com/v1/", "") + "/app_config/store_settings",
        fieldTransforms: [{
          fieldPath: "categories",
          appendMissingElements: {
            values: categories.map((name) => ({ mapValue: { fields: encodeFields({ name, active: true }) } })),
          },
        }],
      },
    });
  }
  return firestoreRequest(":commit", { method: "POST", body: { writes } });
}

async function deleteDocument(path) {
  return firestoreRequest(path, { method: "DELETE" });
}

async function deleteDocuments(paths) {
  const writes = paths.map((path) => ({
    delete: documentsUrl.replace("https://firestore.googleapis.com/v1/", "") + "/" + path,
  }));
  if (!writes.length) return;
  return firestoreRequest(":commit", { method: "POST", body: { writes } });
}

function renderReadDiagnostics() {
  let panel = $("readDiagnostics");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "readDiagnostics";
    panel.className = "glass card";
    panel.innerHTML = '<h3>Firestore read diagnostics</h3><div id="readDiagnosticsBody" class="muted">Checking collections…</div>';
    const dashboard = $("dashboardPage");
    const recent = $("recentOrders")?.parentElement;
    if (recent?.parentElement === dashboard) recent.insertAdjacentElement("afterend", panel);
    else dashboard.append(panel);
  }
  const body = $("readDiagnosticsBody");
  if (!body) return;
  const collections = [
    ["products", "Products"],
    ["orders", "Orders"],
    ["users", "Customers (users)"],
    ["repairOrders", "Repairs (repairOrders)"],
    ["reviews", "Reviews"],
    ["questions", "Questions"],
  ];
  const counts = {
    products: state.products.length,
    orders: state.orders.length,
    users: state.customers.length,
    repairOrders: state.repairs.length,
    reviews: state.reviews.length,
    questions: state.questions.length,
  };
  body.innerHTML = '<p class="notice">Read কমাতে প্রতিটি Collection থেকে সর্বোচ্চ ' + ADMIN_STATE_READ_LIMIT + 'টি রেকর্ড লোড হয়; এখানে সম্পূর্ণ ইতিহাসের তালিকা নয়।</p>' + collections.map(([key, label]) => {
    const error = state.readErrors[key];
    const loaded = state.readStatus[key] === true;
    const status = error
      ? '<span style="color:#ff8585">ERROR — ' + esc(error) + '</span>'
      : loaded
        ? '<span style="color:#65c995">Read successful · ' + counts[key] + ' documents</span>'
        : '<span class="muted">Loading…</span>';
    return '<p><b>' + esc(label) + ':</b> ' + status + '</p>';
  }).join("");
}

function stop() {
  state.unsubs.forEach((unsubscribe) => unsubscribe());
  state.unsubs = [];
  stopRealtimeAlerts();
}

function watch(collectionName, callback, group = false) {
  let stopped = false;
  const refresh = async () => {
    if (stopped || !auth.currentUser) return;
    try {
      const rows = group
        ? await listCollectionGroup(collectionName)
        : await listCollection(collectionName);
      if (stopped) return;
      if (collectionName === "orders") {
        rows.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      }
      delete state.readErrors[collectionName];
      state.readStatus[collectionName] = true;
      callback(rows);
      render();
      renderReadDiagnostics();
    } catch (error) {
      state.readErrors[collectionName] = error.message || "Unknown Firestore error";
      state.readStatus[collectionName] = false;
      renderReadDiagnostics();
      msg(collectionName + ": " + state.readErrors[collectionName], true);
    }
  };
  // Load once on sign-in or explicit manual refresh. Re-reading every 12 seconds
  // repeatedly scanned every document in six collections and exhausted free reads.
  refresh();
  state.unsubs.push(() => {
    stopped = true;
  });
}

// Realtime order and repair notifications (Firestore listeners; no Cloud Functions).
let alertSoundEnabled = localStorage.getItem("msc-alert-sound") === "on";
let alertAudioContext = null;
function updateAlertControls() {
  const soundButton = $("soundToggleBtn");
  if (soundButton) {
    soundButton.textContent = alertSoundEnabled ? "🔔 Sound: On" : "🔕 Sound: Off";
    soundButton.setAttribute("aria-pressed", String(alertSoundEnabled));
  }
}
function playAlertBell() {
  if (!alertSoundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    alertAudioContext ||= new AudioContextClass();
    if (alertAudioContext.state === "suspended") alertAudioContext.resume();
    const now = alertAudioContext.currentTime;
    [880, 1175].forEach((frequency, index) => {
      const oscillator = alertAudioContext.createOscillator();
      const gain = alertAudioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + index * 0.16 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.16 + 0.42);
      oscillator.connect(gain); gain.connect(alertAudioContext.destination);
      oscillator.start(now + index * 0.16); oscillator.stop(now + index * 0.16 + 0.44);
    });
  } catch (error) { console.warn("Notification sound unavailable:", error); }
}
function showOrderBrowserNotification(kind, data, id) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const name = data.customerName || data.name || "নতুন কাস্টমার";
  const phone = data.customerPhone || data.phone || data.phoneNumber || "";
  const detail = kind === "order"
    ? (Array.isArray(data.items) ? data.items.map(item => item.name || item.productName || "Product").join(", ") : data.productName || "নতুন অর্ডার")
    : [data.deviceBrand, data.deviceModel, data.customDescription || data.problemDescription || data.issueType].filter(Boolean).join(" · ") || "নতুন রিপেয়ার বুকিং";
  const amount = kind === "order" ? (data.total ?? data.grandTotal ?? data.amount) : (data.estimatedCost ?? data.estimatedPrice ?? data.totalCost);
  const amountText = amount === undefined || amount === null ? "" : " · ৳" + Number(amount).toLocaleString("en-BD");
  const notification = new Notification(kind === "order" ? "নতুন অর্ডার এসেছে" : "নতুন রিপেয়ার বুকিং", {
    body: name + (phone ? " · " + phone : "") + "\n" + detail + amountText + "\nID: " + id,
    tag: kind + "-" + id,
    icon: "./logo.png",
    renotify: true
  });
  notification.onclick = () => { window.focus(); page(kind === "order" ? "orders" : "repairs"); notification.close(); };
}
function watchNewDocuments(collectionRef, kind, onError) {
  let initialized = false;
  const knownIds = new Set();
  // Keep the live listener bounded to the 10 newest records. The initial snapshot is ignored for alerts, as before.
  const boundedQuery = query(collectionRef, orderBy("createdAt", "desc"), limit(5));
  const unsubscribe = onSnapshot(boundedQuery, snapshot => {
    if (!initialized) {
      snapshot.docs.forEach(document => knownIds.add(document.id));
      initialized = true;
      return;
    }
    snapshot.docChanges().forEach(change => {
      if (change.type !== "added" || knownIds.has(change.doc.id)) return;
      knownIds.add(change.doc.id);
      const data = change.doc.data() || {};
      playAlertBell();
      showOrderBrowserNotification(kind, data, data.orderId || data.bookingId || change.doc.id);
    });
  }, error => {
    console.error("Realtime " + kind + " notification listener failed:", error);
    onError?.(error);
  });
  alertUnsubs.push(unsubscribe);
}
let alertUnsubs = [];
let realtimeAlertsStarted = false;
function stopRealtimeAlerts() {
  alertUnsubs.forEach(unsubscribe => unsubscribe());
  alertUnsubs = [];
  realtimeAlertsStarted = false;
}
function startRealtimeAlerts() {
  if (realtimeAlertsStarted || !auth.currentUser) return;
  realtimeAlertsStarted = true;
  watchNewDocuments(collection(realtimeDb, "orders"), "order", error => {
    stopRealtimeAlerts();
    msg("Orders realtime alerts paused after a Firestore error: " + error.message, true);
  });
  watchNewDocuments(collectionGroup(realtimeDb, "repairOrders"), "repair", error => {
    stopRealtimeAlerts();
    msg("Repair realtime alerts paused after a Firestore error: " + error.message, true);
  });
}
function syncRealtimeAlerts() {
  const browserNotificationsEnabled = "Notification" in window && Notification.permission === "granted";
  if (alertSoundEnabled || browserNotificationsEnabled) startRealtimeAlerts();
  else stopRealtimeAlerts();
}
$("soundToggleBtn")?.addEventListener("click", async () => {
  alertSoundEnabled = !alertSoundEnabled;
  localStorage.setItem("msc-alert-sound", alertSoundEnabled ? "on" : "off");
  if (alertSoundEnabled) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) { alertAudioContext ||= new AudioContextClass(); await alertAudioContext.resume(); }
    } catch {}
  }
  updateAlertControls();
  syncRealtimeAlerts();
});
$("notifyPermissionBtn")?.addEventListener("click", async () => {
  if (!("Notification" in window)) { msg("এই ব্রাউজারে Web Notification সমর্থিত নয়।", true); return; }
  try {
    const permission = await Notification.requestPermission();
    msg(permission === "granted" ? "Browser notifications enabled." : "Browser notification permission: " + permission, permission !== "granted");
    syncRealtimeAlerts();
  } catch (error) { msg("Notification permission failed: " + error.message, true); }
});
updateAlertControls();

function start() {
  stop();
  state.readErrors = {};
  state.readStatus = {};
  renderReadDiagnostics();
  stopRealtimeAlerts();
  syncRealtimeAlerts();
  watch("products", (rows) => {
    state.products = rows.slice(0, ADMIN_STATE_READ_LIMIT);
    state.productsCursor = state.products.at(-1)?.ref?.path || null;
    state.productsHasMore = rows.length > ADMIN_STATE_READ_LIMIT;
    void processPendingOrderStock();
  });
  watch("orders", (rows) => {
    state.orders = rows;
    state.ordersCursor = rows.at(-1) || null;
    state.ordersHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
    void processPendingOrderStock();
  });
  watch("users", (rows) => {
    state.customers = rows;
    state.customersCursor = rows.at(-1)?.ref.path || null;
    state.customersHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
  });
  // Preserve complete order and repair history; admin sign-in/read must never auto-delete records.
  watch("repairOrders", (rows) => {
    state.repairs = rows;
    state.repairsCursor = rows.at(-1)?.ref.path || null;
    state.repairsHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
  }, true);
  watch("reviews", (rows) => {
    state.reviews = rows;
    state.reviewsCursor = rows.at(-1)?.ref.path || null;
    state.reviewsHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
  }, true);
  watch("questions", (rows) => {
    state.questions = rows;
    state.questionsCursor = rows.at(-1)?.ref.path || null;
    state.questionsHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
  }, true);
}


function normalizeWhatsAppNumber(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("88")) return digits;
  if (digits.startsWith("0")) return "88" + digits;
  return "880" + digits;
}
function whatsappButton(phone, message) {
  const number = normalizeWhatsAppNumber(phone);
  if (!phone || !number) return "";
  return '<a class="wa-btn" href="https://api.whatsapp.com/send?phone=' + number + '&text=' + encodeURIComponent(message) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>';
}
function customerUpdateMessage(kind, name, id, status) {
  const greeting = name ? "প্রিয় " + name + " / Dear " + name + "," : "প্রিয় গ্রাহক / Dear Customer,";
  const itemLabel = kind === "Repair" ? "Repair ID" : "Order ID";
  return greeting + "\n\nআপনার " + (kind === "Repair" ? "রিপেয়ারের" : "অর্ডারের") + " আপডেট / Your " + kind.toLowerCase() + " update:\n" +
    itemLabel + ": " + id + "\nবর্তমান স্ট্যাটাস / Current Status: " + status +
    "\n\nMobile Service Center";
}
function exportCsv(filename, headers, rows) {
  const quote = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const csv = "\uFEFF" + [headers, ...rows].map((line) => line.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
function printOrderInvoice(order) {
  const popup = window.open("", "_blank");
  if (!popup) { msg("Allow pop-ups to print the invoice.", true); return; }
  const addressValue = order.shippingAddress ?? order.deliveryAddress ?? order.address ?? "";
  const address = typeof addressValue === "object" ? [addressValue.addressLine, addressValue.address, addressValue.street, addressValue.city, addressValue.postalCode].filter(Boolean).join(", ") : [addressValue, order.city, order.postalCode].filter(Boolean).join(", ");
  const items = orderLineItems(order).map(orderItemView);
  const dateValue = order.createdAt instanceof Date ? order.createdAt : new Date(order.createdAt || Date.now());
  const date = Number.isNaN(dateValue.getTime()) ? "—" : dateValue.toLocaleString("en-BD");
  const rows = items.map((item) => "<tr><td>" + esc(item.name) + "</td><td>" + esc(item.quantity) + "</td><td>৳" + esc(item.price) + "</td><td>৳" + esc(item.subtotal) + "</td></tr>").join("");
  const total = order.total ?? items.reduce((sum, item) => sum + item.subtotal, 0);
  popup.document.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ' + esc(order.orderId || order.id) + '</title><style>body{font:14px Arial,sans-serif;color:#111;margin:0;padding:24px}.invoice{max-width:760px;margin:auto}.head{text-align:center;border-bottom:2px solid #222;padding-bottom:14px}h1{margin:0 0 5px;font-size:25px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:20px 0}.meta div{padding:8px;border:1px solid #ddd}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{padding:10px;border:1px solid #ccc;text-align:left}th{background:#f2f2f2}.total{text-align:right;font-size:19px;font-weight:bold;margin-top:18px}.foot{text-align:center;margin-top:35px;color:#555}@media print{body{padding:0}.no-print{display:none}}</style></head><body><main class="invoice"><header class="head"><h1>Mobile Service Center</h1><div>S.D Arfa Center, Alhaj Kabir Ahmed Chowdhury Bazar, Pekua Pourashava, Pekua, Cox\'s Bazar, 1st Floor, Shop #39</div><div>Business Email: fahimpekua87@gmail.com</div><div>Helpline: 01789106501</div><h2>INVOICE / MEMO</h2></header><section class="meta"><div><b>Customer:</b> ' + esc(order.customerName || order.name || "—") + '</div><div><b>Phone:</b> ' + esc(order.customerPhone || order.phone || "—") + '</div><div><b>Address:</b> ' + esc(address || "—") + '</div><div><b>Order ID:</b> ' + esc(order.orderId || order.id) + '</div><div><b>Date:</b> ' + esc(date) + '</div><div><b>Payment Status:</b> ' + esc(order.paymentStatus || order.status || "—") + '</div></section><table><thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4">Product details unavailable</td></tr>') + '</tbody></table><div class="total">Total: ৳' + esc(total) + '</div><p>Payment Method: ' + esc(order.paymentMethod || "—") + '</p><footer class="foot">Thank you for shopping with Mobile Service Center.</footer><p class="no-print"><button onclick="window.print()">Print / Save PDF</button></p></main><script>window.onload=function(){window.print()}<\/script></body></html>');
  popup.document.close();
}

function row(cells) {
  return "<tr>" + cells.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>";
}

function orderLineItems(order) {
  const raw = order.items ?? order.orderItems ?? order.products ?? order.cartItems ?? order.cart ?? [];
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") return Object.values(raw);
  return [];
}

function orderItemView(item) {
  const productId = item.productId ?? item.id ?? item.productID;
  const product = state.products.find((entry) => String(entry.id) === String(productId));
  const name = item.name ?? item.productName ?? item.title ?? product?.name ?? "Product";
  const image = item.imageUrl ?? item.image ?? item.productImage ?? item.photoUrl ?? product?.imageUrl ?? "";
  const quantity = Number(item.quantity ?? item.qty ?? item.count ?? 1) || 1;
  const price = Number(item.price ?? item.unitPrice ?? item.sellingPrice ?? item.productPrice ?? product?.price ?? 0) || 0;
  return { name, image, quantity, price, subtotal: Number(item.subtotal ?? item.lineTotal ?? (price * quantity)) || 0 };
}

function showOrderDetails(orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return;
  $("orderDetailsModal").dataset.customerUid = "";
  $("orderDetailsTitle").textContent = "Order details";
  void markOrderViewed(order);
  const modal = $("orderDetailsModal");
  const addressValue = order.shippingAddress ?? order.deliveryAddress ?? order.address ?? "";
  const address = typeof addressValue === "object"
    ? [addressValue.addressLine, addressValue.address, addressValue.street, addressValue.city, addressValue.postalCode].filter(Boolean).join(", ")
    : [addressValue, order.city, order.postalCode].filter(Boolean).join(", ");
  const items = orderLineItems(order).map(orderItemView);
  const itemRows = items.length ? items.map((item) =>
    '<div class="order-item"><div class="order-item-image">' +
    (item.image ? '<img src="' + esc(item.image) + '" alt="' + esc(item.name) + '">' : '<span>—</span>') +
    '</div><div class="order-item-info"><b>' + esc(item.name) + '</b><small>৳' + esc(item.price) + ' × ' + esc(item.quantity) +
    '</small></div><strong>৳' + esc(item.subtotal) + '</strong></div>'
  ).join("") : '<p class="muted">এই অর্ডারের সঙ্গে পণ্যের তালিকা সংরক্ষিত নেই।</p>';
  const statuses = ["Pending", "Verified", "Shipped", "Delivered", "Cancelled"];
  modal.dataset.orderId = order.id;
  $("orderDetailsContent").innerHTML =
    '<div class="order-detail-grid">' +
    '<div><small>Customer</small><b>' + esc(order.customerName || order.name || order.userId || "—") + '</b></div>' +
    '<div><small>Phone</small><b>' + esc(order.customerPhone || order.phone || "—") + '</b> ' + whatsappButton(order.customerPhone || order.phone, customerUpdateMessage("Order", order.customerName || order.name, order.orderId || order.id, getOrderStatus(order))) + '</div>' +
    '<div class="full"><small>Delivery address</small><b>' + esc(address || "—") + '</b></div>' +
    '<div><small>Payment method</small><b>' + esc(order.paymentMethod || "—") + '</b></div>' +
    '<div><small>Payment sender phone</small><b>' + esc(order.paymentSenderPhone || "—") + '</b></div>' +
    '<div><small>Transaction ID</small><b>' + esc(order.transactionId || "—") + '</b></div>' +
    '<div><small>Payment status</small><b>' + esc(order.paymentStatus || "—") + '</b></div>' +
    '<div><small>Order status</small><b>' + esc(order.status || "Pending") + '</b></div></div>' +
    '<h3>Ordered products</h3><div class="order-items-list">' + itemRows + '</div>' +
    '<div class="order-total"><span>Total bill</span><strong>৳' +
    esc(order.total ?? items.reduce((sum, item) => sum + item.subtotal, 0)) + '</strong></div>' +
    '<div class="toolbar" style="margin:14px 0"><button type="button" class="invoice-btn" data-print-invoice>Print Invoice / Memo</button><button type="button" class="danger" data-modal-delete-order>Delete Order</button></div>' +
    '<h3>Update order status</h3><div class="order-status-actions">' +
    statuses.map((status) => '<button type="button" data-modal-order-status="' + status + '"' +
      (status === (order.status || "Pending") ? ' class="primary" disabled' : '') + '>' + status + '</button>').join("") +
    '</div>';
  pushAdminModalState("orderDetailsModal");
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}

function showRepairDetails(path) {
  const repair = state.repairs.find((item) => item.ref.path === path);
  if (!repair) return;
  void markRepairViewed(repair);
  const uid = repair.ref.path.split("/")[1] || repair.userId || "";
  const customer = state.customers.find((item) => item.id === uid);
  const phone = repair.customerPhone || repair.phone || customer?.phone || "";
  const name = repair.customerName || repair.name || customer?.name || "—";
  const id = repair.orderId || repair.id;
  const status = repair.status || repair.trackingStatus || "Pending";
  const photos = Array.isArray(repair.photos) && repair.photos.length ? repair.photos : (repair.photoUri ? [repair.photoUri] : []);
  const history = Array.isArray(repair.statusHistory) ? repair.statusHistory : [];
  const historyRows = history.slice().reverse().map((entry) => {
    const rawTime = entry.at ?? entry.createdAt;
    const date = rawTime instanceof Date ? rawTime : typeof rawTime === "number" ? new Date(rawTime) : rawTime ? new Date(rawTime) : null;
    const timeLabel = date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Time unavailable";
    return '<li><b>' + esc(entry.status || "Status update") + '</b> · ' + esc(entry.note || "—") + ' <small>' + esc(timeLabel) + '</small></li>';
  }).join("");
  $("repairDetailsContent").innerHTML =
    '<div class="order-detail-grid">' +
    '<div><small>Customer</small><b>' + esc(name) + '</b></div>' +
    '<div><small>Phone</small><b>' + esc(phone || "—") + '</b> ' + whatsappButton(phone, customerUpdateMessage("Repair", name, id, status)) + '</div>' +
    '<div><small>Repair ID</small><b>' + esc(id) + '</b></div>' +
    '<div><small>Booking date</small><b>' + esc(repair.dateCreated || "—") + '</b></div>' +
    '<div><small>Current status</small><b>' + esc(status) + '</b></div>' +
    '<div><small>Device</small><b>' + esc([repair.deviceBrand, repair.deviceModel].filter(Boolean).join(" ") || "—") + '</b></div>' +
    '<div><small>Repair category</small><b>' + esc(repair.repairCategory || "—") + '</b></div>' +
    '<div><small>Service mode</small><b>' + esc(repair.serviceMode || "—") + '</b></div>' +
    '<div><small>Preferred date</small><b>' + esc(repair.preferredDate || "—") + '</b></div>' +
    '<div><small>Preferred time</small><b>' + esc(repair.preferredTime || "—") + '</b></div>' +
    '<div class="full"><small>Pickup / service address</small><b>' + esc(repair.pickupAddress || "—") + '</b></div>' +
    '<div><small>Payment method</small><b>' + esc(repair.paymentMethod || "—") + '</b></div>' +
    '<div class="full"><small>Problem description</small><b>' + esc(repair.customDescription || repair.issueType || "—") + '</b></div>' +
    '<div><small>Estimated cost</small><b>৳' + esc(repair.estimatedCost ?? "—") + '</b></div>' +
    '<div><small>Final cost</small><b>৳' + esc(repair.finalCost ?? "—") + '</b></div>' +
    '<div class="full"><small>Technician note</small><b>' + esc(repair.technicianNote || "—") + '</b></div></div>' +
    '<h3>Status history</h3>' + (historyRows ? '<ol>' + historyRows + '</ol>' : '<p class="muted">No status history has been recorded for this booking.</p>') +
    (photos.length ? '<h3>Repair photos</h3><div class="product-image-previews">' + photos.map((url,index) => '<button type="button" class="image-preview-trigger" data-image-preview="' + esc(url) + '" aria-label="Repair photo ' + (index + 1) + ' বড় করে দেখুন"><img class="preview" src="' + esc(url) + '" alt="Repair photo ' + (index + 1) + '"></button>').join("") + '</div>' : "");
  const modal=$("repairDetailsModal");
  modal.dataset.repairPath=path;
  pushAdminModalState("repairDetailsModal");
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden","false");
}

function closeOrderDetails() {
  const modal = $("orderDetailsModal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  modal.dataset.orderId = "";
  modal.dataset.customerUid = "";
  modal.dataset.feedbackPath = "";
  clearAdminModalState("orderDetailsModal");
}

async function updateOrderStatusFromModal(status) {
  const orderId = $("orderDetailsModal").dataset.orderId;
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || !["Pending", "Verified", "Shipped", "Delivered", "Cancelled"].includes(status)) return;
  try {
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    const entry = { status, note: "Status updated by admin", at: Date.now() };
    await applyOrderPatch(order, {
      status,
      trackingStatus: status,
      statusHistory: [...history, entry],
      viewedByAdmin: true,
      updatedAt: new Date(),
    });
    order.status = status;
    order.trackingStatus = status;
    if (status === "Cancelled") order.stockRestored = true;
    order.statusHistory = [...history, entry];
    order.viewedByAdmin = true;
    render();
    showOrderDetails(orderId);
    msg("Order status updated.");
  } catch (error) {
    msg(error.message || "Order status could not be updated.", true);
  }
}

function isProductInStock(product) {
  return product.inStock === undefined
    ? Number(product.stockQuantity ?? 0) > 0
    : product.inStock !== false;
}

function getOrderStatus(order) {
  const status = String(order.status || order.trackingStatus || "Pending").trim();
  return ["Pending", "Verified", "Shipped", "Delivered", "Cancelled"].includes(status) ? status : "Pending";
}

function renderOrderFilterTabs() {
  const container = $("orderFilterTabs");
  if (!container) return;
  const tabs = [
    { id: "unchecked", label: "New / Unchecked", count: state.orders.filter((order) => order.viewedByAdmin !== true).length },
    { id: "all", label: "All", count: state.orders.length },
    ...["Pending", "Verified", "Shipped", "Delivered", "Cancelled"].map((status) => ({
      id: status, label: status, count: state.orders.filter((order) => getOrderStatus(order) === status).length,
    })),
  ];
  container.innerHTML = tabs.map((tab) =>
    '<button type="button" class="order-filter-tab" role="tab" data-order-filter="' + esc(tab.id) +
    '" aria-pressed="' + (state.orderFilter === tab.id ? "true" : "false") + '">' +
    esc(tab.label) + '<span class="order-filter-count">' + tab.count + '</span></button>'
  ).join("");
}

function getRepairFilterStatus(repair) {
  const status = String(repair.status || repair.trackingStatus || "Pending").trim().toLowerCase();
  if (status === "cancelled" || status === "canceled") return "Cancelled";
  if (status === "delivered") return "Delivered";
  if (status === "completed") return "Completed";
  if (["in progress", "diagnosing", "repairing", "confirmed", "ready for delivery", "ready"].includes(status)) return "In Progress";
  return "Pending";
}

function renderRepairFilterTabs() {
  const container = $("repairFilterTabs");
  if (!container) return;
  const tabs = [
    { id: "unchecked", label: "New / Unchecked", count: state.repairs.filter((repair) => repair.viewedByAdmin !== true).length },
    { id: "all", label: "All", count: state.repairs.length },
    ...["Pending", "In Progress", "Completed", "Delivered", "Cancelled"].map((status) => ({
      id: status, label: status, count: state.repairs.filter((repair) => getRepairFilterStatus(repair) === status).length,
    })),
  ];
  container.innerHTML = tabs.map((tab) =>
    '<button type="button" class="order-filter-tab" role="tab" data-repair-filter="' + esc(tab.id) +
    '" aria-pressed="' + (state.repairFilter === tab.id ? "true" : "false") + '">' +
    esc(tab.label) + '<span class="order-filter-count">' + tab.count + '</span></button>'
  ).join("");
}

async function markRepairViewed(repair) {
  if (!repair || repair.viewedByAdmin === true) return;
  try {
    await patchDocument(repair.ref.path, { viewedByAdmin: true });
    repair.viewedByAdmin = true;
    render();
  } catch (error) {
    msg("Could not save repair viewed state: " + (error.message || "Unknown error"), true);
  }
}

function getDocumentDate(record) {
  const value = record.createdAt ?? record.created_at ?? record.bookingDate ?? record.orderDate;
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value < 1e12 ? value * 1000 : value);
  if (typeof value === "string" || value?.toDate) {
    const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

async function runOldRecordCleanup() {
  if (state.cleanupInProgress || state.cleanupCompleted ||
      state.readStatus.orders !== true || state.readStatus.repairOrders !== true) return;
  state.cleanupInProgress = true;
  const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000;
  const expired = [
    ...state.orders.filter((order) => ["Delivered", "Cancelled"].includes(getOrderStatus(order)) &&
      getDocumentDate(order)?.getTime() < cutoff).map((order) => order.ref.path),
    ...state.repairs.filter((repair) => ["Delivered", "Cancelled"].includes(getRepairFilterStatus(repair)) &&
      getDocumentDate(repair)?.getTime() < cutoff).map((repair) => repair.ref.path),
  ];
  try {
    for (let index = 0; index < expired.length; index += 450) {
      await deleteDocuments(expired.slice(index, index + 450));
    }
    const expiredSet = new Set(expired);
    state.orders = state.orders.filter((order) => !expiredSet.has(order.ref.path));
    state.repairs = state.repairs.filter((repair) => !expiredSet.has(repair.ref.path));
    state.cleanupCompleted = true;
    if (expired.length) {
      render();
      msg("Auto-cleanup: " + expired.length + " delivered/cancelled records older than 60 days deleted.");
    }
  } catch (error) {
    msg("Auto-cleanup could not finish: " + (error.message || "Unknown error"), true);
  } finally {
    state.cleanupInProgress = false;
  }
}

async function markOrderViewed(order) {
  if (!order || order.viewedByAdmin === true) return;
  try {
    await applyOrderPatch(order, { viewedByAdmin: true });
    order.viewedByAdmin = true;
    render();
  } catch (error) {
    msg("Could not save order viewed state: " + (error.message || "Unknown error"), true);
  }
}

function render() {
  $("productCount").textContent = state.products.length;
  $("orderCount").textContent = state.orders.length;
  $("customerCount").textContent = state.customers.length;
  $("repairCount").textContent = state.repairs.length;
  const unseenOrders = state.orders.filter((order) => order.viewedByAdmin !== true).length;
  const unseenRepairs = state.repairs.filter((repair) => repair.viewedByAdmin !== true).length;
  [["bottomOrderBadge", unseenOrders], ["bottomRepairBadge", unseenRepairs]].forEach(([id, count]) => {
    const badge = $(id);
    if (!badge) return;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
  });
  $("reviewsCount").textContent = state.reviews.length;
  $("questionsCount").textContent = state.questions.length;
  const revenue = state.orders.filter((order) =>
    getOrderStatus(order) !== "Cancelled" &&
    (order.paymentStatus === "Verified" || order.paymentStatus === "Paid - Cash on Delivery")
  ).reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  $("totalRevenue").textContent = "৳" + revenue.toLocaleString("en-BD", { maximumFractionDigits: 2 });
  const now = new Date();
  $("todayOrderCount").textContent = state.orders.filter((order) => { const date = order.createdAt instanceof Date ? order.createdAt : new Date(order.createdAt || 0); return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate(); }).length;

  $("productsTable").innerHTML = state.products.map((product) => {
    const stock = Math.max(0, Number(product.stockQuantity ?? product.stock ?? 0));
    const low = stock <= 2;
    const productStatus = String(product.productStatus || product.status || "published").toLowerCase();
    const statusLabel = productStatus === "draft" ? "Draft" : productStatus === "archived" ? "Archived" : stock <= 0 ? "Out of Stock" : isProductInStock(product) ? "Published" : "Inactive";
    const createdDate = getDocumentDate(product);
    const dateLabel = createdDate ? createdDate.toLocaleDateString("en-GB") : "—";
    const regularPrice = Number(product.originalPrice) > 0 ? Number(product.originalPrice) : Number(product.price) || 0;
    return row([
      '<input type="checkbox" class="msc-product-select" value="' + esc(product.id) + '" aria-label="Select ' + esc(product.name) + '">',
      ('<img class="preview" src="' + esc(product.images?.[0] || product.imageUrl || categoryImageUrl(product.category)) + '" alt="' + esc(product.name) + '">'),
      "<b>" + esc(product.name) + "</b>",
      esc(product.category),
      "#" + esc(product.id),
      esc(dateLabel),
      "৳" + esc(regularPrice),
      "৳" + esc(product.price),
      (stock > 0 ? '<span class="stock-badge stock-quantity">' + stock.toLocaleString("bn-BD") + '</span>' : '<span class="stock-badge stock-out">0</span>'),
      '<span class="msc-product-status msc-status-' + esc(statusLabel.toLowerCase().replace(/\s+/g,"-")) + '">' + esc(statusLabel) + '</span>',
      '<button type="button" data-replace-image="' + esc(product.id) + '">Replace image</button> <button data-edit="' + esc(product.id) + '">Edit</button> <button type="button" data-stock="' + esc(product.id) + '">' + (isProductInStock(product) ? "Mark Out of Stock" : "Mark In Stock") + '</button> <button class="danger" data-del="' + esc(product.id) + '">Delete</button>',
    ]);
  }).join("");
  const loadMoreProductsButton = $("loadMoreProductsBtn");
  const loadMoreProductsStatus = $("loadMoreProductsStatus");
  if (loadMoreProductsButton) {
    loadMoreProductsButton.hidden = !state.productsHasMore;
    loadMoreProductsButton.disabled = state.productsLoadingMore;
    loadMoreProductsButton.textContent = state.productsLoadingMore ? "লোড হচ্ছে…" : "আরো পণ্য";
  }
  if (loadMoreProductsStatus) {
    loadMoreProductsStatus.textContent = state.productsLoadingMore
      ? "আরো পণ্য লোড হচ্ছে…"
      : state.products.length + "টি পণ্য দেখানো হচ্ছে" + (state.productsHasMore ? " · আরো পণ্য আছে" : " · সব পণ্য দেখানো হয়েছে");
  }

  renderOrderFilterTabs();
  const visibleOrders = state.orders.filter((order) => {
    if (state.orderFilter === "unchecked") return order.viewedByAdmin !== true;
    if (state.orderFilter === "all") return true;
    return getOrderStatus(order) === state.orderFilter;
  });
  $("ordersTable").innerHTML = visibleOrders.map((order) => {
    const status = getOrderStatus(order);
    const payment = order.paymentStatus || "—";
    const canVerify = ["bKash", "Nagad", "Rocket"].includes(order.paymentMethod)
      && Boolean(order.transactionId) && payment === "Pending verification";
    const canCollectCash = order.paymentMethod === "Cash on Delivery"
      && status === "Delivered" && payment === "Unpaid - Cash on Delivery";
    const isNew = order.viewedByAdmin !== true;
    return row([
      (isNew ? '<span class="order-new-badge">NEW</span><br>' : "") + esc(order.orderId || order.id),
      esc(order.customerName || order.name || order.userId) + "<br><small>" + esc(order.customerPhone || order.phone || "") + "</small> " + whatsappButton(order.customerPhone || order.phone, customerUpdateMessage("Order", order.customerName || order.name, order.orderId || order.id, status)) + "<br><small>" + esc(order.customerEmail || "") + "</small>",
      esc([order.shippingAddress, order.city, order.postalCode].filter(Boolean).join(", ") || "—"),
      esc(order.paymentMethod || "—") + "<br>" + esc(payment),
      esc(order.paymentSenderPhone || "—"),
      esc(order.transactionId || "—"),
      "৳" + esc(order.total ?? "—"),
      esc(status),
      '<button type="button" data-view-order="' + esc(order.id) + '">View</button> ' +
      '<button data-pay="Verified" data-id="' + esc(order.id) + '"' + (canVerify ? "" : " disabled") + '>Verify</button> ' +
      '<button class="danger" data-pay="Rejected" data-id="' + esc(order.id) + '"' + (canVerify ? "" : " disabled") + '>Reject</button> ' +
      (canCollectCash ? '<button data-pay="Collected" data-id="' + esc(order.id) + '">Mark Cash Received</button> ' : "") +
      '<select data-order="' + esc(order.id) + '">' +
      ["Pending", "Verified", "Shipped", "Delivered", "Cancelled"].map((value) =>
        '<option value="' + value + '"' + (value === status ? " selected" : "") + '>' + value + "</option>"
      ).join("") + '</select> <button type="button" class="danger" data-delete-order="' + esc(order.id) + '">Delete Order</button>',
    ]);
  }).join("") || '<tr><td class="order-empty" colspan="9">No orders in this filter.</td></tr>';

  const loadMoreOrdersBtn = $("loadMoreOrdersBtn");
  if (loadMoreOrdersBtn) {
    loadMoreOrdersBtn.hidden = !state.ordersHasMore;
    loadMoreOrdersBtn.disabled = state.ordersLoadingMore;
    loadMoreOrdersBtn.textContent = state.ordersLoadingMore ? "Loading…" : "Load More Orders";
  }
  const ordersLoadMoreStatus = $("ordersLoadMoreStatus");
  if (ordersLoadMoreStatus) {
    ordersLoadMoreStatus.textContent = state.ordersLoadingMore
      ? "Loading the next page…"
      : state.ordersHasMore
        ? state.orders.length + " orders loaded. More records are available."
        : state.orders.length + " orders loaded.";
  }

  $("customersTable").innerHTML = state.customers.map((customer) => row([
    esc(customer.id), esc(customer.name), esc(customer.email), esc(customer.phone),
    '<button type="button" data-view-customer="' + esc(customer.id) + '">View</button> ' +
    '<button type="button" class="danger" data-delete-customer="' + esc(customer.id) + '">Delete Profile</button>',
  ])).join("");
  const loadMoreCustomersBtn = $("loadMoreCustomersBtn");
  if (loadMoreCustomersBtn) {
    loadMoreCustomersBtn.hidden = !state.customersHasMore;
    loadMoreCustomersBtn.disabled = state.customersLoadingMore;
    loadMoreCustomersBtn.textContent = state.customersLoadingMore ? "Loading…" : "Load More Customers";
  }
  const customersLoadMoreStatus = $("customersLoadMoreStatus");
  if (customersLoadMoreStatus) {
    customersLoadMoreStatus.textContent = state.customersLoadingMore
      ? "Loading the next page…"
      : state.customersHasMore
        ? state.customers.length + " customers loaded. More records are available."
        : state.customers.length + " customers loaded.";
  }

  renderRepairFilterTabs();
  const visibleRepairs = state.repairs.filter((repair) => {
    if (state.repairFilter === "unchecked") return repair.viewedByAdmin !== true;
    if (state.repairFilter === "all") return true;
    return getRepairFilterStatus(repair) === state.repairFilter;
  });
  $("repairsTable").innerHTML = visibleRepairs.map((repair) => {
    const status = repair.status || "Pending";
    const isNew = repair.viewedByAdmin !== true;
    const repairPhotos = Array.isArray(repair.photos) && repair.photos.length ? repair.photos : (repair.photoUri ? [repair.photoUri] : []);
    const photo = repairPhotos.length
      ? '<div class="product-image-previews">' + repairPhotos.slice(0, 3).map((url, index) =>
          '<button type="button" class="image-preview-trigger" data-image-preview="' + esc(url) + '" aria-label="Repair photo ' + (index + 1) + ' বড় করে দেখুন"><img class="preview" src="' + esc(url) + '" alt="Repair photo ' + (index + 1) + '"></button>'
        ).join("") + '</div>'
      : "—";
    const repairUid = repair.ref.path.split("/")[1] || repair.userId || "";
    const repairCustomer = state.customers.find((customer) => customer.id === repairUid);
    const repairPhone = repair.customerPhone || repair.phone || repairCustomer?.phone || "";
    const repairId = repair.orderId || repair.id;
    const repairMessage = customerUpdateMessage("Repair", repair.customerName || repair.name || repairCustomer?.name, repairId, status);
    return row([
      (isNew ? '<span class="order-new-badge">NEW</span><br>' : "") + esc(repair.orderId || repair.id),
      esc(repair.ref.path.split("/")[1] || "—") + "<br><small>" + esc(repairPhone || "Phone unavailable") + "</small> " + whatsappButton(repairPhone, repairMessage),
      esc([repair.deviceBrand, repair.deviceModel].filter(Boolean).join(" ")),
      esc(repair.customDescription || repair.issueType || "—") + "<br>" + photo,
      esc(status),
      '<button type="button" data-view-repair="' + esc(repair.ref.path) + '">View</button> <select data-repair-path="' + esc(repair.ref.path) + '">' +
      ["Pending", "Confirmed", "Diagnosing", "Repairing", "Ready", "Ready for Delivery", "Completed", "Delivered", "Cancelled"].map((value) =>
        '<option value="' + value + '"' + (value === status ? " selected" : "") + '>' + value + "</option>"
      ).join("") + "</select><div class='repair-edit'><label>Estimated Cost (৳)</label><input class='inline-field' type='number' min='0' step='0.01' data-repair-estimated value='" + esc(repair.estimatedCost ?? "") + "'><label>Final Cost (৳)</label><input class='inline-field' type='number' min='0' step='0.01' data-repair-final value='" + esc(repair.finalCost ?? "") + "'><label>Technician Note</label><textarea class='inline-field' data-repair-note>" + esc(repair.technicianNote || "") + "</textarea><button type='button' data-repair-save='" + esc(repair.ref.path) + "'>Save Cost / Note</button></div>",
    ]);
  }).join("") || '<tr><td class="order-empty" colspan="6">No repair bookings in this filter.</td></tr>';
  const loadMoreRepairsBtn = $("loadMoreRepairsBtn");
  if (loadMoreRepairsBtn) {
    loadMoreRepairsBtn.hidden = !state.repairsHasMore;
    loadMoreRepairsBtn.disabled = state.repairsLoadingMore;
    loadMoreRepairsBtn.textContent = state.repairsLoadingMore ? "Loading…" : "Load More Repairs";
  }
  const repairsLoadMoreStatus = $("repairsLoadMoreStatus");
  if (repairsLoadMoreStatus) {
    repairsLoadMoreStatus.textContent = state.repairsLoadingMore
      ? "Loading the next page…"
      : state.repairsHasMore
        ? state.repairs.length + " repair bookings loaded. More records are available."
        : state.repairs.length + " repair bookings loaded.";
  }

  const feedback = state.reviews.map((item) => ({ ...item, kind: "Review" }))
    .concat(state.questions.map((item) => ({ ...item, kind: "Question" })));
  $("feedbackTable").innerHTML = feedback.map((item) => row([
    item.kind,
    esc(item.productId),
    esc(item.userName || item.userId),
    esc(item.message),
    esc(getDocumentDate(item)?.toLocaleString() || "—"),
    item.kind === "Review" ? (Number(item.rating || 0) + "/5") : (item.answer ? "Answered" : "Waiting for reply"),
    (item.kind === "Question" && item.ref.path.startsWith("products/")
      ? '<button type="button" data-reply-feedback="' + esc(item.ref.path) + '">' + (item.answer ? "Edit Reply" : "Reply") + '</button> '
      : "") +
    '<button type="button" class="danger" data-feedback="' + esc(item.ref.path) + '">Delete</button>',
  ])).join("") || '<tr><td class="order-empty" colspan="7">No reviews or questions found.</td></tr>';
  for (const kind of ["reviews", "questions"]) {
    const button = $("loadMore" + (kind === "reviews" ? "Reviews" : "Questions") + "Btn");
    const status = $("loadMore" + (kind === "reviews" ? "Reviews" : "Questions") + "Status");
    const hasMore = kind === "reviews" ? state.reviewsHasMore : state.questionsHasMore;
    const loading = kind === "reviews" ? state.reviewsLoadingMore : state.questionsLoadingMore;
    const count = kind === "reviews" ? state.reviews.length : state.questions.length;
    if (button) {
      button.hidden = !hasMore;
      button.disabled = loading;
      button.textContent = loading ? "Loading…" : (kind === "reviews" ? "Load More Reviews" : "Load More Questions");
    }
    if (status) status.textContent = loading ? "Loading…" : count + " " + kind + " loaded" + (hasMore ? "; more available." : ".");
  }

  $("recentOrders").innerHTML = state.orders.slice(0, 6).map((order) =>
    "<p>" + esc(order.orderId || order.id) + " · ৳" + esc(order.total) + " · " +
    esc(order.paymentStatus || order.status) + "</p>"
  ).join("") || "—";
}

function renderProductImagePreviews() {
  const container = $("productImagePreviews");
  if (!container) return;
  const items = [
    ...state.productImages.map((src, index) => ({ kind: "existing", src, index })),
    ...state.selectedProductFiles.map((file, index) => ({ kind: "file", src: URL.createObjectURL(file), index, file })),
  ];
  const fragment = document.createDocumentFragment();
  items.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "product-image-preview";
    const img = document.createElement("img");
    img.alt = (item.kind === "existing" ? "Saved image " : "New image ") + (index + 1);
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.src = item.src;
    img.addEventListener("error", () => {
      img.alt = "Image preview unavailable";
      img.removeAttribute("src");
      card.classList.add("image-preview-unavailable");
      const fallback = document.createElement("span");
      fallback.textContent = "Preview unavailable";
      card.prepend(fallback);
      if (item.kind === "file" && item.src.startsWith("blob:")) URL.revokeObjectURL(item.src);
    }, { once: true });
    if (item.kind === "file") {
      img.addEventListener("load", () => URL.revokeObjectURL(item.src), { once: true });
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove image");
    remove.dataset.removeProductImage = item.kind + ":" + item.index;
    remove.textContent = "×";
    card.append(img, remove);
    fragment.append(card);
  });
  container.replaceChildren(fragment);
  $("imageHint").textContent = items.length + "/4 images selected";
}

function clearForm() {
  $("productForm").reset();
  $("productDocId").value = "";
  state.imageUrl = "";
  state.productImages = [];
  state.productImageSource = "";
  state.selectedProductFiles = [];
  $("pImage").value = "";
  $("pCamera").value = "";
  $("imageHint").textContent = "";
  $("productImagePreviews").innerHTML = "";
  $("productUploadStatus").textContent = "";
  $("productUploadStatus").dataset.loading = "false";
  $("productForm").classList.add("hidden");
}

async function autoFillProductFromAI() {
  const modelInput = $("pName");
  const button = $("aiProductAutoFillBtn");
  const modelName = modelInput?.value.trim() || "";
  if (!modelName) {
    msg("AI দিয়ে তথ্য আনতে আগে Product Model লিখুন।", true);
    modelInput?.focus();
    return;
  }
  const getWorkerUrl = window.getMscTelegramWorkerUrl;
  const baseUrl = typeof getWorkerUrl === "function" ? getWorkerUrl() : "";
  if (!baseUrl) {
    msg("App Control → Telegram Order & Repair Alerts থেকে Cloudflare Worker URL সেট করে Save করুন।", true);
    return;
  }
  let endpoint;
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("invalid");
    endpoint = parsed.origin + parsed.pathname.replace(/\/+$/, "") + "/ai-product";
  } catch {
    msg("Cloudflare Worker URL সঠিক HTTPS URL নয়। App Control সেটিংস যাচাই করুন।", true);
    return;
  }
  if (button) { button.disabled = true; button.dataset.originalText ||= button.textContent; button.textContent = "✨ AI তথ্য খুঁজছে…"; }
  try {
    const user = auth.currentUser;
    if (!user) throw new Error("Admin sign-in required.");
    const idToken = await user.getIdToken();
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
      body: JSON.stringify({ modelName })
    });
    let result;
    try { result = await response.json(); } catch { throw new Error("Worker থেকে সঠিক JSON response পাওয়া যায়নি।"); }
    if (!response.ok || result?.ok !== true || !result.product) throw new Error(result?.error || "AI তথ্য আনতে পারেনি।");
    const product = result.product;
    $("pName").value = product.name || modelName;
    $("pBrand").value = product.brand || "";
    $("pSku").value = product.model || modelName;
    $("pWarranty").value = product.warranty || "Warranty details to be confirmed";
    $("pCategory").value = product.category || "";
    $("pType").value = product.productSubcategory || product.type || "";
    $("pBadge").value = product.badge || "";
    $("pColors").value = Array.isArray(product.colors) ? product.colors.join(", ") : String(product.colors || "");
    $("pDescription").value = product.description || "";
    $("pSpecs").value = Object.entries(product.specifications || {}).map(([key, value]) => key + "=" + value).join("\n");
    const suggestedPrice = Number(product.suggestedPriceBDT);
    if (Number.isFinite(suggestedPrice) && suggestedPrice > 0) $("pPrice").value = suggestedPrice;
    const originalPrice = Number(product.originalPriceBDT);
    if (Number.isFinite(originalPrice) && originalPrice > suggestedPrice) $("pOriginal").value = originalPrice;
    COMPATIBILITY_FIELDS.forEach(([field, inputId]) => {
      $(inputId).value = parseModelList(product.compatibility?.[field]).join(", ");
    });
    renderGroundingEvidence("aiGroundingEvidence", result);
    window.showAdminToast?.("Google Search-ভিত্তিক তথ্য ও আনুমানিক দাম ফর্মে পূরণ হয়েছে। প্রকাশের আগে উৎস ও পণ্যের মিল যাচাই করুন।", "success");
  } catch (error) {
    msg("AI Auto-Fill ব্যর্থ: " + (error.message || "অজানা সমস্যা"), true);
  } finally {
    if (button) { button.disabled = false; button.textContent = button.dataset.originalText || "✨ AI Auto-Fill (সব তথ্য আনুন)"; }
  }
}


let bulkProductDrafts = [];
let bulkJsonUploadInProgress = false;
const BULK_JSON_REQUIRED_KEYS = ["name", "category", "price", "stock"];

function setBulkJsonProgress(completed, total, statusText) {
  const wrap = $("bulkJsonProgressWrap");
  const percent = total ? Math.min(100, Math.round(completed / total * 100)) : 0;
  wrap?.classList.remove("hidden");
  $("bulkJsonProgressBar").style.width = percent + "%";
  $("bulkJsonProgressLabel").textContent = statusText || ("Uploading " + completed + " of " + total + "...");
  $("bulkJsonProgressPercent").textContent = percent + "%";
}
function parseBulkJsonSpecifications(value, index) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      const name = String(key).trim();
      if (!name) throw new Error("Product " + (index + 1) + ": specification key খালি রাখা যাবে না।");
      if (item !== null && typeof item === "object") throw new Error("Product " + (index + 1) + ": specification value string/number হতে হবে।");
      return [name, item == null ? "" : String(item)];
    }));
  }
  if (typeof value === "string") return specs(value);
  throw new Error("Product " + (index + 1) + ": specifications JSON object অথবা key=value text হতে হবে।");
}
function validateBulkJsonProducts(rawText) {
  let parsed;
  try { parsed = JSON.parse(rawText); } catch (error) { throw new Error("JSON syntax ভুল: " + error.message); }
  if (!Array.isArray(parsed)) throw new Error("Root value অবশ্যই JSON array হতে হবে।");
  if (parsed.length < 5 || parsed.length > 100) throw new Error("একবারে ৫ থেকে ১০০টি product দিতে হবে। বর্তমানে " + parsed.length + "টি আছে।");
  return parsed.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Product " + (index + 1) + " একটি JSON object নয়।");
    const missing = BULK_JSON_REQUIRED_KEYS.filter(key => !Object.prototype.hasOwnProperty.call(item, key));
    if (missing.length) throw new Error("Product " + (index + 1) + "-এ প্রয়োজনীয় field নেই: " + missing.join(", "));
    const name = String(item.name ?? "").trim();
    const category = String(item.category ?? "").trim();
    if (!name) throw new Error("Product " + (index + 1) + "-এর name খালি।");
    if (!category) throw new Error("Product " + (index + 1) + "-এর category খালি।");
    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) throw new Error("Product " + (index + 1) + "-এর price ০-এর বেশি হতে হবে।");
    const stock = Number(item.stock);
    if (!Number.isSafeInteger(stock) || stock < 0) throw new Error("Product " + (index + 1) + "-এর stock ০ বা তার বেশি পূর্ণসংখ্যা হতে হবে।");
    const regularPrice = item.regularPrice === "" || item.regularPrice == null ? null : Number(item.regularPrice);
    if (regularPrice !== null && (!Number.isFinite(regularPrice) || regularPrice <= price)) throw new Error("Product " + (index + 1) + "-এর regularPrice price-এর চেয়ে বেশি হতে হবে।");
    const colors = Array.isArray(item.colors) ? item.colors.map(value => String(value).trim()).filter(Boolean) : typeof item.colors === "string" ? parseModelList(item.colors) : [];
    const suppliedImageUrl = String(item.imageUrl ?? "").trim();
    if (suppliedImageUrl) {
      let url;
      try { url = new URL(suppliedImageUrl); } catch { throw new Error("Product " + (index + 1) + "-এর imageUrl সঠিক URL নয়।"); }
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Product " + (index + 1) + "-এর imageUrl public HTTPS হতে হবে।");
    }
    return {
      name, brand: String(item.brand ?? "").trim(), model: String(item.model ?? "").trim(),
      warranty: String(item.warranty ?? "").trim(), price, stock, regularPrice,
      category, subCategory: String(item.subCategory ?? item.type ?? "").trim(), badge: String(item.badge ?? "").trim(),
      colors, description: String(item.description ?? "").trim(),
      specifications: item.specifications == null ? {} : parseBulkJsonSpecifications(item.specifications, index),
      imageUrl: suppliedImageUrl
    };
  });
}
async function uploadBulkJsonProducts() {
  if (bulkJsonUploadInProgress) return;
  const status = $("bulkJsonUploadStatus");
  try {
    const products = validateBulkJsonProducts($("bulkProductsJsonInput").value.trim());
    if (!auth.currentUser) throw new Error("প্রিভিউ দেখতে Admin হিসেবে লগইন করুন।");
    bulkProductDrafts = products.map(product => ({
      ...product,
      type: product.subCategory,
      originalPrice: product.regularPrice ?? "",
      compatibility: {},
      imageUrl: product.imageUrl || categoryImageUrl(product.category),
      imageSource: product.imageUrl ? "manual-url" : "auto-category"
    }));
    renderBulkPreview();
    $("bulkPreviewWrap").classList.remove("hidden");
    $("bulkSaveStatus").textContent = "";
    status.style.color = "";
    status.textContent = products.length + "টি পণ্যের প্রিভিউ তৈরি হয়েছে। তথ্য ও ছবি যাচাই/এডিট করে নিচের Add All বাটনে চাপুন। এখনো Firestore-এ সেভ হয়নি।";
    $("bulkPreviewWrap").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    status.textContent = error.message || "JSON validation failed.";
    status.style.color = "#ff8585";
  }
}
function bulkStatus(message, error = false) {
  const node = $("bulkImportStatus");
  if (node) { node.textContent = message; node.style.color = error ? "#ff8585" : ""; }
}
function bulkWorkerEndpoint(route) {
  const base = typeof window.getMscTelegramWorkerUrl === "function" ? window.getMscTelegramWorkerUrl() : "";
  if (!base) throw new Error("App Control → Telegram Order & Repair Alerts থেকে Cloudflare Worker URL সেট করুন।");
  const parsed = new URL(base);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Cloudflare Worker URL সঠিক HTTPS URL নয়।");
  return parsed.origin + parsed.pathname.replace(/\/+$/, "") + "/" + route;
}
function renderBulkPreview() {
  const wrap = $("bulkPreviewWrap"), host = $("bulkPreviewCards");
  if (!wrap || !host) return;
  wrap.classList.toggle("hidden", !bulkProductDrafts.length);
  host.innerHTML = bulkProductDrafts.map((p, i) => `<article class="bulk-preview-card" data-bulk-card="${i}">
    <h4>${i + 1}. ${esc(p.name || p.model || "Product")}</h4>
    <img class="bulk-preview-image" data-bulk-image-preview="${i}" src="${esc(p.imageUrl || "")}" alt="Product image" style="${p.imageUrl ? "" : "display:none"}"><div class="bulk-preview-image" data-bulk-image-empty="${i}" style="display:${p.imageUrl ? "none" : "grid"};place-items:center;color:var(--muted)">ছবি যোগ করুন</div>
    <label>Product Name</label><input data-bulk-field="name" value="${esc(p.name)}">
    <label>Product Image</label>
    <div class="toolbar" style="gap:8px;flex-wrap:wrap"><button type="button" data-bulk-gallery="${i}" class="primary">📱 ফোন থেকে ছবি নির্বাচন</button><input data-bulk-gallery-input="${i}" type="file" accept="image/*" hidden><small data-bulk-image-status="${i}" class="muted" role="status" aria-live="polite"></small></div>
    <label>অথবা Product Image URL (HTTPS)</label><input data-bulk-field="imageUrl" type="url" value="${esc(p.imageUrl || "")}" placeholder="https://...">
    <div class="bulk-two"><div><label>Brand</label><input data-bulk-field="brand" value="${esc(p.brand)}"></div><div><label>Model / SKU</label><input data-bulk-field="model" value="${esc(p.model)}"></div></div>
    <div class="bulk-two"><div><label>Price (৳)</label><input data-bulk-field="price" type="number" min="0" step=".01" value="${esc(p.price)}"></div><div><label>Regular / MRP Price (৳)</label><input data-bulk-field="originalPrice" type="number" min="0" step=".01" value="${esc(p.originalPrice || "")}"></div></div>
    <div class="bulk-two"><div><label>Stock</label><input data-bulk-field="stock" type="number" min="0" step="1" value="${esc(p.stock)}"></div><div><label>Warranty</label><input data-bulk-field="warranty" value="${esc(p.warranty)}"></div></div>
    <div class="bulk-two"><div><label>Category</label><input data-bulk-field="category" value="${esc(p.category)}"></div><div><label>Type / Sub-category</label><input data-bulk-field="type" value="${esc(p.type)}"></div></div>
    <div class="bulk-two"><div><label>Colors (comma separated)</label><input data-bulk-field="colors" value="${esc((p.colors || []).join(", "))}"></div><div><label>Compatible Battery Models</label><input data-bulk-field="compatibleBatteryModels" value="${esc(parseModelList(p.compatibility?.compatibleBatteryModels).join(", "))}"></div></div>
    <div class="bulk-two"><div><label>Compatible Display Models</label><input data-bulk-field="compatibleDisplayModels" value="${esc(parseModelList(p.compatibility?.compatibleDisplayModels).join(", "))}"></div><div><label>Compatible Part Models</label><input data-bulk-field="compatiblePartModels" value="${esc(parseModelList(p.compatibility?.compatiblePartModels).join(", "))}"></div></div>
    <div class="bulk-two"><div><label>Compatible Cover Models</label><input data-bulk-field="compatibleCoverModels" value="${esc(parseModelList(p.compatibility?.compatibleCoverModels).join(", "))}"></div><div><label>Compatible Tempered Glass Models</label><input data-bulk-field="compatibleGlassModels" value="${esc(parseModelList(p.compatibility?.compatibleGlassModels).join(", "))}"></div></div>
    <label>Description (English)</label><textarea data-bulk-field="description">${esc(p.description)}</textarea>
    <label>Specifications (one key=value per line)</label><textarea data-bulk-field="specifications">${esc(Object.entries(p.specifications || {}).map(([k,v]) => k+"="+v).join("\n"))}</textarea>
    <button type="button" data-bulk-remove="${i}" class="danger">এই আইটেম বাদ দিন</button>
  </article>`).join("");
}
$("bulkPreviewCards").addEventListener("input", event => {
  const card = event.target.closest("[data-bulk-card]");
  const field = event.target.dataset.bulkField;
  if (!card || !field) return;
  const p = bulkProductDrafts[Number(card.dataset.bulkCard)];
  if (!p) return;
  if (field === "specifications") p.specifications = specs(event.target.value);
  else if (field === "colors") p.colors = parseModelList(event.target.value);
  else if (field === "imageUrl") { p.imageUrl = event.target.value.trim(); p.imageSource = p.imageUrl ? "manual-url" : "auto-category"; const image = card.querySelector("[data-bulk-image-preview]"); const empty = card.querySelector("[data-bulk-image-empty]"); if (image) { image.src = p.imageUrl; image.style.display = p.imageUrl ? "" : "none"; } if (empty) empty.style.display = p.imageUrl ? "none" : "grid"; }
  else if (COMPATIBILITY_FIELDS.some(([key]) => key === field)) {
    p.compatibility ||= {};
    p.compatibility[field] = parseModelList(event.target.value);
  } else p[field] = event.target.value;
  if (field === "name") card.querySelector("h4").textContent = (Number(card.dataset.bulkCard)+1)+". "+event.target.value;
});
$("bulkPreviewCards").addEventListener("click", event => {
  const galleryButton = event.target.closest("[data-bulk-gallery]");
  if (galleryButton) {
    const card = galleryButton.closest("[data-bulk-card]");
    card?.querySelector("[data-bulk-gallery-input]")?.click();
    return;
  }
  const button = event.target.closest("[data-bulk-remove]");
  if (!button) return;
  bulkProductDrafts.splice(Number(button.dataset.bulkRemove),1);
  renderBulkPreview();
});
$("bulkPreviewCards").addEventListener("change", async event => {
  const input = event.target.closest("[data-bulk-gallery-input]");
  if (!input) return;
  const card = input.closest("[data-bulk-card]");
  const index = Number(input.dataset.bulkGalleryInput);
  const product = bulkProductDrafts[index];
  const file = input.files?.[0];
  input.value = "";
  if (!card || !product || !file) return;
  const button = card.querySelector("[data-bulk-gallery]");
  const status = card.querySelector("[data-bulk-image-status]");
  const image = card.querySelector("[data-bulk-image-preview]");
  const empty = card.querySelector("[data-bulk-image-empty]");
  const urlInput = card.querySelector('[data-bulk-field="imageUrl"]');
  if (button) { button.disabled = true; button.textContent = "ছবি আপলোড হচ্ছে…"; }
  if (status) status.textContent = "ফোনের ছবি প্রস্তুত ও আপলোড হচ্ছে…";
  try {
    const imageUrl = await uploadProductImage(file, cloudinaryError => {
      if (status) status.textContent = "Cloudinary ব্যর্থ; বিকল্প নিরাপদ সংরক্ষণ চেষ্টা হচ্ছে…";
    });
    product.imageUrl = imageUrl;
    product.imageSource = "admin-upload";
    if (urlInput) urlInput.value = imageUrl;
    if (image) { image.src = imageUrl; image.style.display = ""; }
    if (empty) empty.style.display = "none";
    if (status) status.textContent = "ফোনের ছবি যোগ হয়েছে। Add চাপলে পণ্যের সঙ্গে সেভ হবে।";
  } catch (error) {
    if (status) status.textContent = error.message || "ছবি আপলোড হয়নি। আবার চেষ্টা করুন।";
  } finally {
    if (button) { button.disabled = false; button.textContent = "📱 ফোন থেকে ছবি নির্বাচন"; }
  }
});
async function generateBulkProducts() {
  const text = $("bulkProductText").value.trim();
  const priceRaw = $("bulkDefaultPrice").value.trim();
  const stockRaw = $("bulkDefaultStock").value.trim();
  const prefix = $("bulkCategoryPrefix").value.trim();
  if (text.length < 3) { bulkStatus("আগে প্রোডাক্ট/মডেলের লিস্ট পেস্ট করুন।", true); return; }
  if (priceRaw && (!Number.isFinite(Number(priceRaw)) || Number(priceRaw) <= 0)) { bulkStatus("Default Price সঠিক হতে হবে।", true); return; }
  if (stockRaw && (!Number.isSafeInteger(Number(stockRaw)) || Number(stockRaw) < 0)) { bulkStatus("Default Stock পূর্ণসংখ্যা ০ বা তার বেশি হতে হবে।", true); return; }
  const button = $("bulkGenerateBtn");
  button.disabled = true; button.textContent = "✨ AI তালিকা তৈরি করছে…";
  try {
    const user = auth.currentUser;
    if (!user) throw new Error("Admin sign-in required.");
    const idToken = await user.getIdToken();
    const response = await fetch(bulkWorkerEndpoint("ai-bulk-products"), {method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+idToken},body:JSON.stringify({text,categoryPrefix:prefix,defaultPrice:priceRaw ? Number(priceRaw) : 0,defaultStock:stockRaw ? Number(stockRaw) : 0})});
    const result = await response.json().catch(()=>({}));
    if (!response.ok || result?.ok !== true || !Array.isArray(result.products) || !result.products.length) {
      const failures = Array.isArray(result?.failedProducts) ? result.failedProducts : [];
      const detail = failures.map(item => item.name + ": " + item.error).join(" | ");
      throw new Error(detail || result?.error || "AI কোনো প্রোডাক্ট তৈরি করতে পারেনি।");
    }
    bulkProductDrafts = result.products.slice(0,25).map(p=>({...p,price:priceRaw ? Number(priceRaw) : (Number(p.suggestedPriceBDT) > 0 ? Number(p.suggestedPriceBDT) : ""),originalPrice:p.originalPriceBDT ?? "",stock:stockRaw ? Number(stockRaw) : 0,imageUrl:"",compatibility:p.compatibility||{}}));
    renderGroundingEvidence("bulkGroundingEvidence", result);
    renderBulkPreview();
    const failures = Array.isArray(result.failedProducts) ? result.failedProducts : [];
    const failureSummary = failures.length ? " ব্যর্থ: " + failures.map(item => item.name + " (" + item.error + ")").join(" | ") : "";
    bulkStatus("প্রিভিউ প্রস্তুত: "+bulkProductDrafts.length+"টি সফল। প্রতিটি তথ্য যাচাই করুন; ছবি প্রয়োজন হলে প্রতিটি পণ্যের Image URL দিন।"+failureSummary, failures.length > 0);
  } catch (error) { bulkStatus(error.message || "AI Bulk Import ব্যর্থ হয়েছে।", true); }
  finally { button.disabled = false; button.textContent = "✨ AI দিয়ে সবগুলো ফর্ম তৈরি করুন"; }
}
async function saveBulkProducts() {
  if (!bulkProductDrafts.length) { $("bulkSaveStatus").textContent = "সেভ করার মতো প্রোডাক্ট নেই।"; return; }
  const button = $("bulkSaveAllBtn");
  button.disabled = true;
  try {
    const drafts = bulkProductDrafts.map((p,i)=> {
      const price = Number(p.price), stock = Number(p.stock);
      if (!String(p.name||"").trim()) throw new Error("প্রোডাক্ট "+(i+1)+"-এর নাম নেই।");
      if (!String(p.category||"").trim()) throw new Error("প্রোডাক্ট "+(i+1)+"-এর ক্যাটাগরি নেই।");
      if (!Number.isFinite(price) || price <= 0) throw new Error("প্রোডাক্ট "+(i+1)+"-এর Google Search-যাচাইকৃত দাম ০-এর বেশি দিন।");
      const originalPrice = p.originalPrice === "" || p.originalPrice == null ? null : Number(p.originalPrice);
      if (originalPrice !== null && (!Number.isFinite(originalPrice) || originalPrice <= price)) throw new Error("প্রোডাক্ট "+(i+1)+"-এর MRP বর্তমান দামের চেয়ে বেশি হতে হবে।");
      if (!Number.isSafeInteger(stock) || stock < 0) throw new Error("প্রোডাক্ট "+(i+1)+"-এর Stock পূর্ণসংখ্যা হতে হবে।");
      return p;
    });
    const startId = await getNextProductId();
    const entries = drafts.map((p,i)=> {
      const id = startId+i;
      const images = p.imageUrl ? [p.imageUrl] : [categoryImageUrl(p.category)].filter(Boolean);
      return {path:"products/"+id,data:{id,name:String(p.name).trim(),brand:String(p.brand||"").trim(),modelSku:String(p.model||"").trim(),warranty:String(p.warranty||"").trim(),specifications:p.specifications&&typeof p.specifications==="object"?p.specifications:{},description:String(p.description||"").trim(),price:Number(p.price),originalPrice:p.originalPrice===""||p.originalPrice==null?undefined:Number(p.originalPrice),stockQuantity:Number(p.stock),stock:Number(p.stock),inStock:Number(p.stock)>0,category:String(p.category).trim(),badge:String(p.badge||"").trim(),type:productTypeCode(p.category,p.type),productSubcategory:String(p.type||"").trim(),colors:Array.isArray(p.colors)?p.colors:[],productStatus:"published",...Object.fromEntries(COMPATIBILITY_FIELDS.map(([field])=>[field,parseModelList(p.compatibility?.[field])])),imageUrl:images[0]||"",images,imageSource:p.imageSource||(p.imageUrl?"manual-url":"auto-category"),createdAt:new Date(),updatedAt:new Date()},createOnly:true};
    });
    for (let offset=0;offset<entries.length;offset+=400) {
      $("bulkSaveStatus").textContent = "Firestore-এ "+Math.min(offset+400,entries.length)+"/"+entries.length+"টি সেভ হচ্ছে…";
      const batch = entries.slice(offset,offset+400);
      await commitDocumentUpdates(batch, batch.map((entry) => entry.data.category));
    }
    const savedProducts = entries.map(entry => ({ ...entry.data, id: String(entry.data.id), productStatus: "published", ref: { path: entry.path } }));
    state.products = [...savedProducts, ...state.products].slice(0, ADMIN_STATE_READ_LIMIT);
    render();
    document.dispatchEvent(new CustomEvent("msc:products-changed"));
    $("bulkProductsJsonInput").value = "";
    bulkProductDrafts = [];
    $("bulkPreviewCards").innerHTML = "";
    $("bulkPreviewWrap").classList.add("hidden");
    $("smartBulkImportModal").classList.add("hidden");
    $("smartBulkImportModal").setAttribute("aria-hidden","true");
    window.showAdminToast?.(entries.length+"টি প্রোডাক্ট সফলভাবে Firestore-এ সেভ হয়েছে।","success");
    $("bulkSaveStatus").textContent = "";
  } catch (error) {
    $("bulkSaveStatus").textContent = error.message || "Bulk save ব্যর্থ হয়েছে।";
    window.showAdminToast?.($("bulkSaveStatus").textContent,"danger");
  } finally { button.disabled = false; }
}

function specs(text) {
  const result = {};
  text.split("\n").forEach((line) => {
    const separator = line.indexOf("=");
    if (separator > 0) result[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  });
  return result;
}

function flattenSpecificationJson(value, prefix = "", depth = 0, output = {}) {
  if (depth > 6) throw new Error("JSON nesting সর্বোচ্চ ৬ স্তর হতে পারবে।");
  if (value === null || value === undefined) return output;
  if (Array.isArray(value)) {
    const text = value.filter(item => item !== null && item !== undefined).map(item =>
      typeof item === "object" ? JSON.stringify(item) : String(item)
    ).join(", ").replace(/[\r\n]+/g, " ");
    if (prefix && text) output[prefix] = text;
    return output;
  }
  if (typeof value === "object") {
    for (const [rawKey, child] of Object.entries(value)) {
      const key = rawKey.trim().replace(/[=\r\n]+/g, " ").trim();
      if (!key || ["__proto__", "prototype", "constructor"].includes(key)) continue;
      const path = prefix ? prefix + " / " + key : key;
      if (child && typeof child === "object" && !Array.isArray(child)) flattenSpecificationJson(child, path, depth + 1, output);
      else if (child !== null && child !== undefined) output[path] = Array.isArray(child)
        ? child.filter(item => item !== null && item !== undefined).map(item => typeof item === "object" ? JSON.stringify(item) : String(item)).join(", ").replace(/[\r\n]+/g, " ")
        : String(child).replace(/[\r\n]+/g, " ");
      if (Object.keys(output).length > 200) throw new Error("একটি JSON ফাইলে সর্বোচ্চ ২০০টি Specification entry রাখা যাবে।");
    }
    return output;
  }
  if (prefix) output[prefix] = String(value).replace(/[\r\n]+/g, " ");
  return output;
}

function edit(product) {
  $("productDocId").value = product.id;
  $("pName").value = product.name || "";
  $("pBrand").value = product.brand || "";
  $("pSku").value = product.modelSku || "";
  $("pWarranty").value = product.warranty || "";
  $("pPrice").value = product.price ?? "";
  $("pStock").value = Number(product.stockQuantity ?? product.stock ?? 0);
  $("pInStock").checked = isProductInStock(product);
  if ($("pProductStatus")) $("pProductStatus").value = ["draft","archived"].includes(String(product.productStatus || product.status || "").toLowerCase()) ? String(product.productStatus || product.status).toLowerCase() : "published";
  $("pOriginal").value = product.originalPrice ?? "";
  $("pCategory").value = product.category || "";
  $("pType").value = product.productSubcategory || product.type || "";
  $("pBadge").value = product.badge || "";
  $("pColors").value = (product.colors || []).join(",");
  $("pDescription").value = product.description || "";
  $("pSpecs").value = Object.entries(product.specifications || {}).map(([key, value]) => key + "=" + value).join("\n");
  COMPATIBILITY_FIELDS.forEach(([field, inputId]) => { $(inputId).value = parseModelList(product[field]).join(", "); });
  $("pImageUrl").value = /^https:\/\//i.test(product.imageUrl || "") ? product.imageUrl : "";
  state.productImages = Array.isArray(product.images) && product.images.length
    ? product.images.filter((value) => typeof value === "string" && value)
    : (product.imageUrl ? [product.imageUrl] : []);
  state.productImageSource = String(product.imageSource || "");
  state.imageUrl = state.productImages[0] || "";
  state.selectedProductFiles = [];
  $("pImage").value = "";
  renderProductImagePreviews();
  $("productForm").classList.remove("hidden");
}

async function verifyProductImageUrl(rawUrl, timeoutMs = 15000) {
  const raw = String(rawUrl || "").trim();
  if (!raw) throw new Error("একটি Product Image URL দিন।");
  if (!raw.startsWith("data:image/")) {
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error("সঠিক HTTPS Image URL দিন।"); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      throw new Error("Image URL অবশ্যই public HTTPS হতে হবে।");
    }
  }
  await new Promise((resolve, reject) => {
    const probe = new Image();
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.onload = null;
      probe.onerror = null;
      probe.removeAttribute("src");
      error ? reject(error) : resolve();
    };
    const timer = window.setTimeout(() => finish(new Error("ছবিটি লোড হতে ১৫ সেকেন্ডের বেশি সময় লাগছে। URL বা image hosting যাচাই করুন।")), timeoutMs);
    probe.referrerPolicy = "no-referrer";
    probe.decoding = "async";
    probe.onload = () => {
      if (probe.naturalWidth > 0 && probe.naturalHeight > 0) finish();
      else finish(new Error("URL-টি থেকে বৈধ ছবি পাওয়া যায়নি।"));
    };
    probe.onerror = () => finish(new Error("এই URL থেকে ছবি লোড করা যায়নি। সরাসরি image file-এর HTTPS URL ব্যবহার করুন।"));
    probe.src = raw;
  });
  return raw;
}

async function getNextProductId() {
  // The Admin product list is intentionally capped at 100 documents. Never
  // allocate a new ID from that partial in-memory list: query the highest
  // numeric schema ID directly, reading at most one document.
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "products" }],
        orderBy: [{ field: { fieldPath: "id" }, direction: "DESCENDING" }],
        limit: 1,
      },
    },
  });
  const latest = (response || []).find((item) => item.document);
  const highestId = latest ? Number(documentFromRest(latest.document).id) : 0;
  if (!Number.isSafeInteger(highestId) || highestId < 0) {
    throw new Error("সর্বশেষ Product ID যাচাই করা যায়নি। Product list Refresh করে আবার চেষ্টা করুন।");
  }
  return highestId + 1;
}

async function saveProduct(event) {
  event.preventDefault();
  const saveButton = $("saveProductBtn");
  const uploadStatus = $("productUploadStatus");
  if (saveButton) saveButton.disabled = true;
  if (uploadStatus) { uploadStatus.textContent = ""; uploadStatus.dataset.loading = "false"; }
  try {
    const oldId = $("productDocId").value;
    const id = oldId ? Number(oldId) : await getNextProductId();
    const name = $("pName").value.trim();
    const category = $("pCategory").value.trim();
    const price = Number($("pPrice").value);
    const originalPrice = $("pOriginal").value.trim() ? Number($("pOriginal").value) : undefined;
    const stockQuantity = Number($("pStock").value);
    if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) throw new Error("Stock quantity must be a whole number of 0 or more.");
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Product ID is invalid. Refresh the product list and try again.");
    if (!name) throw new Error("Product name is required.");
    if (!category) throw new Error("Product category is required.");
    if (!Number.isFinite(price) || price <= 0) throw new Error("Enter a valid product price greater than zero.");
    if (originalPrice !== undefined && (!Number.isFinite(originalPrice) || originalPrice <= price)) {
      throw new Error("Regular / MRP price must be greater than the current selling price.");
    }

    const manualImageUrl = $("pImageUrl").value.trim();
    if (manualImageUrl && !state.productImages.includes(manualImageUrl)) {
      if (uploadStatus) { uploadStatus.textContent = "Checking product image URL…"; uploadStatus.dataset.loading = "true"; }
      await verifyProductImageUrl(manualImageUrl);
      state.productImages.unshift(manualImageUrl);
      state.productImageSource = "manual-url";
      state.imageUrl = manualImageUrl;
      renderProductImagePreviews();
    }
    if (state.productImages.length + state.selectedProductFiles.length > 4) {
      throw new Error("A product can have a maximum of 4 images.");
    }
    if (state.selectedProductFiles.some((file) => !isSupportedProductImageFile(file) || file.size > MAX_PRODUCT_IMAGE_FILE_BYTES)) {
      throw new Error("প্রতিটি ছবি বৈধ image file এবং ১৫ MB বা তার কম হতে হবে।");
    }
    const newImages = [];
    for (let index = 0; index < state.selectedProductFiles.length; index += 1) {
      if (uploadStatus) {
        uploadStatus.textContent = "Compressing image " + (index + 1) + " of " + state.selectedProductFiles.length + "…";
        uploadStatus.dataset.loading = "true";
      }
      newImages.push(await uploadProductImage(state.selectedProductFiles[index], (cloudinaryError) => {
        if (uploadStatus) uploadStatus.textContent = "Cloudinary upload failed; using compressed Firestore fallback: " + (cloudinaryError?.message || "upload unavailable");
      }));
    }
    // A newly selected gallery image must become primary, ahead of any old auto-generated image.
    const images = [...newImages, ...state.productImages].slice(0, 4);
    const imageUrl = images[0] || "";
    const imageSource = newImages.length ? "admin-upload" : state.productImageSource;
    const data = {
      id,
      name,
      brand: $("pBrand").value.trim(),
      modelSku: $("pSku").value.trim(),
      warranty: $("pWarranty").value.trim(),
      specifications: specs($("pSpecs").value),
      description: $("pDescription").value.trim(),
      price,
      originalPrice,
      stockQuantity,
      stock: stockQuantity,
      inStock: stockQuantity > 0 && $("pInStock").checked,
      productStatus: $("pProductStatus")?.value || "published",
      category,
      badge: $("pBadge").value.trim(),
      type: productTypeCode(category, $("pType").value.trim()),
      productSubcategory: $("pType").value.trim(),
      colors: parseModelList($("pColors").value),
      ...Object.fromEntries(COMPATIBILITY_FIELDS.map(([field, inputId]) => [field, parseModelList($(inputId).value)])),
      imageUrl,
      images,
      imageSource,
      updatedAt: new Date(),
      ...(!oldId ? { createdAt: new Date() } : {}),
    };
    await commitDocumentUpdates([{
      path: "products/" + id,
      data,
      ...(oldId ? { mustExist: true } : { createOnly: true }),
    }], [category]);
    // The Admin data loader is intentionally one-shot to protect Firestore reads.
    // Keep the current product table in sync locally instead of triggering a full
    // collection refresh after every Add/Edit operation.
    const existingIndex = state.products.findIndex((product) => String(product.id) === String(id));
    const savedProduct = {
      ...(existingIndex >= 0 ? state.products[existingIndex] : {}),
      ...data,
      id: String(id),
      ref: { path: "products/" + id },
    };
    if (existingIndex >= 0) state.products[existingIndex] = savedProduct;
    else state.products = [savedProduct, ...state.products].slice(0, ADMIN_STATE_READ_LIMIT);
    clearForm();
    render();
    document.dispatchEvent(new CustomEvent("msc:products-changed"));
    msg("Product saved.");
  } catch (error) {
    msg(error.message || "Product could not be saved.", true);
    if (uploadStatus) { uploadStatus.textContent = error.message || "Image upload failed."; uploadStatus.dataset.loading = "false"; }
  } finally {
    if (saveButton) saveButton.disabled = false;
    if (uploadStatus) uploadStatus.dataset.loading = "false";
  }
}

const stockProcessingOrders = new Set();

async function processPendingOrderStock() {
  if (state.readStatus.products !== true || state.readStatus.orders !== true) return;
  const pending = state.orders.filter(order =>
    order.stockDeducted === false && order.stockProcessingAttempted !== true &&
    getOrderStatus(order) !== "Cancelled" && !stockProcessingOrders.has(order.id)
  );
  for (const order of pending) {
    stockProcessingOrders.add(order.id);
    try {
      const totals = new Map();
      for (const item of orderLineItems(order)) {
        const productId = item.productId ?? item.id ?? item.productID;
        const quantity = Number(item.quantity ?? item.qty ?? item.count ?? 1);
        if (productId === undefined || productId === null || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
        const key = String(productId);
        totals.set(key, (totals.get(key) || 0) + quantity);
      }
      const refs = [...totals.keys()].map(id => doc(realtimeDb, "products", id));
      const orderRef = doc(realtimeDb, "orders", order.id);
      const mirrorRef = order.userId ? doc(realtimeDb, "users", order.userId, "orders", order.id) : null;
      const result = await runTransaction(realtimeDb, async transaction => {
        const latestOrder = await transaction.get(orderRef);
        if (!latestOrder.exists() || latestOrder.data().stockDeducted === true ||
            latestOrder.data().stockProcessingAttempted === true ||
            String(latestOrder.data().status || latestOrder.data().trackingStatus || "").trim().toLowerCase() === "cancelled") return { skipped: true };
        const snapshots = [];
        for (const ref of refs) snapshots.push(await transaction.get(ref));
        let stockIssue = "";
        snapshots.forEach((snapshot, index) => {
          const quantity = totals.get([...totals.keys()][index]);
          if (!snapshot.exists()) stockIssue = "Product missing: " + [...totals.keys()][index];
          else {
            const product = snapshot.data();
            const current = Number(product.stockQuantity ?? product.stock ?? 0);
            if (!Number.isSafeInteger(current) || current < quantity || product.inStock === false) {
              stockIssue = "Insufficient stock for " + (product.name || [...totals.keys()][index]);
            }
          }
        });
        const patch = stockIssue
          ? { stockProcessingAttempted: true, stockIssue, stockDeducted: false }
          : { stockProcessingAttempted: true, stockDeducted: true, stockDeductedAt: new Date() };
        if (!stockIssue) snapshots.forEach((snapshot, index) => {
          const product = snapshot.data();
          const quantity = totals.get([...totals.keys()][index]);
          const remaining = Number(product.stockQuantity ?? product.stock ?? 0) - quantity;
          transaction.update(refs[index], { stockQuantity: remaining, stock: remaining, inStock: remaining > 0, updatedAt: new Date() });
        });
        transaction.update(orderRef, patch);
        if (mirrorRef) transaction.set(mirrorRef, patch, { merge: true });
        return { patch, stockIssue };
      });
      if (result.skipped) continue;
      Object.assign(order, result.patch);
      if (result.stockIssue) msg("Order " + (order.orderId || order.id) + ": " + result.stockIssue, true);
      else msg("Stock updated for order " + (order.orderId || order.id) + ".");
      render();
    } catch (error) {
      msg("Stock sync failed for order " + (order.orderId || order.id) + ": " + (error.message || "Unknown error"), true);
    } finally {
      stockProcessingOrders.delete(order.id);
    }
  }
}

async function getOrderStockRestoration(order) {
  if (!order || order.stockDeducted !== true || order.stockRestored === true) return [];
  const totals = new Map();
  for (const item of orderLineItems(order)) {
    const productId = item.productId ?? item.id ?? item.productID;
    const quantity = Number(item.quantity ?? item.qty ?? item.count ?? 1);
    if (productId === undefined || productId === null || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
    const key = String(productId);
    totals.set(key, (totals.get(key) || 0) + quantity);
  }
  const updates = [];
  for (const [productId, quantity] of totals) {
    let document;
    try { document = await firestoreRequest("products/" + encodeURIComponent(productId)); }
    catch (error) {
      if (/404|NOT_FOUND/i.test(String(error.message || ""))) continue;
      throw error;
    }
    const product = documentFromRest(document);
    const stock = Math.max(0, Number(product.stockQuantity ?? product.stock ?? 0)) + quantity;
    updates.push({ path: "products/" + productId, data: { stockQuantity: stock, stock, inStock: stock > 0, updatedAt: new Date() } });
  }
  return updates;
}

async function applyOrderPatch(order, patch) {
  if (patch.status !== "Cancelled") {
    const updates = [{ path: "orders/" + order.id, data: patch }];
    if (order.userId) updates.push({ path: "users/" + order.userId + "/orders/" + order.id, data: patch });
    await commitDocumentUpdates(updates);
    return;
  }

  // Cancellation and stock restoration must be one Firestore transaction.
  // A read-then-batch-write could overwrite stock deducted by another order.
  const orderRef = doc(realtimeDb, "orders", order.id);
  await runTransaction(realtimeDb, async (transaction) => {
    const orderSnapshot = await transaction.get(orderRef);
    if (!orderSnapshot.exists()) throw new Error("Order no longer exists.");
    const latest = orderSnapshot.data();
    const userId = latest.userId || order.userId;
    const mirrorRef = userId ? doc(realtimeDb, "users", userId, "orders", order.id) : null;
    const shouldRestore = latest.stockDeducted === true && latest.stockRestored !== true;
    const totals = new Map();
    if (shouldRestore) {
      for (const item of orderLineItems(latest)) {
        const productId = item.productId ?? item.id ?? item.productID;
        const quantity = Number(item.quantity ?? item.qty ?? item.count ?? 1);
        if (productId === undefined || productId === null || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
        const key = String(productId);
        totals.set(key, (totals.get(key) || 0) + quantity);
      }
    }
    const productRefs = [...totals.keys()].map((id) => doc(realtimeDb, "products", id));
    const productSnapshots = [];
    for (const ref of productRefs) productSnapshots.push(await transaction.get(ref));

    productSnapshots.forEach((snapshot, index) => {
      if (!snapshot.exists()) return;
      const product = snapshot.data();
      const quantity = totals.get([...totals.keys()][index]);
      const stock = Math.max(0, Number(product.stockQuantity ?? product.stock ?? 0)) + quantity;
      transaction.update(productRefs[index], {
        stockQuantity: stock, stock, inStock: stock > 0, updatedAt: new Date()
      });
    });

    const orderPatch = { ...patch, stockRestored: true };
    transaction.update(orderRef, orderPatch);
    if (mirrorRef) transaction.set(mirrorRef, orderPatch, { merge: true });
  });
  order.status = "Cancelled";
  order.trackingStatus = "Cancelled";
  order.stockRestored = true;
}

async function assertTransactionIdUnique(order) {
  const transactionId = String(order?.transactionId || "").trim();
  if (!transactionId) throw new Error("Transaction ID is missing.");
  const response = await firestoreRequest(":runQuery", {
    method: "POST",
    body: {
      structuredQuery: {
        from: [{ collectionId: "orders" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "transactionId" },
            op: "EQUAL",
            value: { stringValue: transactionId },
          },
        },
        limit: 2,
      },
    },
  });
  const duplicate = (response || [])
    .filter((item) => item.document)
    .map((item) => documentFromRest(item.document))
    .find((item) => item.id !== order.id);
  if (duplicate) throw new Error("This Transaction ID is already linked to another order. Verify the merchant transaction before proceeding.");
}

async function pay(id, status) {
  const order = state.orders.find((item) => item.id === id);
  if (!order) return;
  const isWalletPayment = ["bKash", "Nagad", "Rocket"].includes(order.paymentMethod)
    && Boolean(order.transactionId) && order.paymentStatus === "Pending verification";
  const isCashCollection = status === "Collected" && order.paymentMethod === "Cash on Delivery"
    && getOrderStatus(order) === "Delivered" && order.paymentStatus === "Unpaid - Cash on Delivery";
  if (status === "Collected" ? !isCashCollection : !isWalletPayment) {
    msg("This payment is not eligible for the selected action.", true);
    return;
  }
  if (status === "Verified" && !confirm("Confirm you checked this transaction in the merchant account and the amount matches?")) return;
  if (status === "Rejected" && !confirm("Reject this payment submission?")) return;
  if (status === "Collected" && !confirm("Confirm that the full Cash on Delivery amount was received from the customer?")) return;
  try {
    if (status === "Verified") await assertTransactionIdUnique(order);
    const reviewedAt = new Date();
    const paymentStatus = status === "Collected" ? "Paid - Cash on Delivery" : status;
    const paymentPatch = {
      paymentStatus,
      paymentReviewedAt: reviewedAt,
      paymentReviewedBy: state.user.uid,
      viewedByAdmin: true,
      ...(status === "Verified"
        ? { paymentVerifiedAt: reviewedAt, paymentVerifiedBy: state.user.uid }
        : status === "Rejected"
          ? { paymentRejectedAt: reviewedAt, paymentRejectedBy: state.user.uid }
          : { paymentCollectedAt: reviewedAt, paymentCollectedBy: state.user.uid }),
    };
    await applyOrderPatch(order, paymentPatch);
    order.paymentStatus = paymentStatus;
    order.viewedByAdmin = true;
    render();
    msg(status === "Collected" ? "Cash collection recorded." : "Payment status updated.");
  } catch (error) {
    msg(error.message, true);
  }
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (error) {
    const invalidCredential = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(error.code);
    $("loginStatus").textContent = invalidCredential ? dict[state.lang].invalidCredential : error.message;
  }
});

$("resetPasswordBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  if (!email) { $("loginStatus").textContent = dict[state.lang].enterEmail; $("email").focus(); return; }
  try {
    await sendPasswordResetEmail(auth, email);
    $("loginStatus").textContent = dict[state.lang].resetSent;
  } catch (error) {
    $("loginStatus").textContent = dict[state.lang].resetFailed + (error.message || "Unknown error");
  }
});

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  if (!user) {
    stop();
    $("loginView").classList.remove("hidden");
    $("appView").classList.add("hidden");
    $("logoutBtn").classList.add("hidden");
    $("refreshBtn").classList.add("hidden");
    return;
  }
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims.admin !== true) {
      $("loginStatus").textContent = "Access denied: admin == true claim required.";
      await signOut(auth);
      return;
    }
    $("claimState").textContent = "admin == true";
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");
    $("logoutBtn").classList.remove("hidden");
    $("refreshBtn").classList.remove("hidden");
    start();
    initAppControl(auth, config, databaseId);
    msg("Connected to the configured Firestore database.");
  } catch (error) {
    msg(error.message, true);
    await signOut(auth);
  }
});

$("logoutBtn").onclick = () => signOut(auth);
$("refreshBtn").onclick = () => {
  start();
  window.dispatchEvent(new CustomEvent("msc:admin-refresh"));
  msg("Data refresh requested.");
};
$("nav").onclick = (event) => {
  const button = event.target.closest("[data-page]");
  if (button) page(button.dataset.page);
};
$("mobileBottomNav").onclick = (event) => {
  const button = event.target.closest("[data-page]");
  if (button) page(button.dataset.page);
};
$("aiProductAutoFillBtn").onclick = autoFillProductFromAI;
$("smartBulkImportOpenBtn").onclick = () => openAdminModal("smartBulkImportModal");
$("smartBulkImportCloseBtn").onclick = closeBulkImporter;
$("smartBulkImportModal").addEventListener("click", event => {
  if (event.target === $("smartBulkImportModal")) $("smartBulkImportCloseBtn").click();
});
$("bulkGenerateBtn").onclick = generateBulkProducts;
$("bulkJsonUploadBtn").addEventListener("click", uploadBulkJsonProducts);
$("bulkSaveAllBtn").onclick = saveBulkProducts;
$("newProductBtn").onclick = () => {
  clearForm();
  $("productForm").classList.remove("hidden");
};
$("pImageUrlAddBtn").addEventListener("click", async (event) => {
  event.preventDefault();
  event.stopPropagation();
  const input = $("pImageUrl");
  const button = $("pImageUrlAddBtn");
  const raw = input.value.trim();
  if (!raw) { msg("একটি Product Image URL দিন।", true); input.focus(); return; }
  if (state.productImages.includes(raw)) { msg("এই ছবিটি ইতিমধ্যে যুক্ত আছে।", true); return; }
  if (state.productImages.length + state.selectedProductFiles.length >= 4) { msg("সর্বোচ্চ ৪টি ছবি রাখা যাবে।", true); return; }
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "ছবি যাচাই হচ্ছে…";
  try {
    await verifyProductImageUrl(raw);
    state.productImages.unshift(raw);
    state.productImageSource = "manual-url";
    state.imageUrl = raw;
    input.value = "";
    renderProductImagePreviews();
    msg("ছবিটি যাচাই করে প্রিভিউতে যুক্ত হয়েছে।");
  } catch (error) {
    msg(error.message || "ছবিটি যাচাই করা যায়নি।", true);
    input.focus();
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
});
const addSelectedProductFiles = (event) => {
  const incoming = Array.from(event.target.files || []);
  const valid = incoming.filter(file => isSupportedProductImageFile(file) && file.size <= MAX_PRODUCT_IMAGE_FILE_BYTES);
  const invalid = incoming.length - valid.length;
  const remaining = Math.max(0, 4 - state.productImages.length - state.selectedProductFiles.length);
  if (invalid) msg("কিছু ছবি বাদ গেছে। শুধু image file এবং সর্বোচ্চ ১৫ MB-এর ছবি নির্বাচন করুন।", true);
  if (valid.length > remaining) msg("সর্বোচ্চ ৪টি Product image রাখা যাবে।", true);
  state.selectedProductFiles.push(...valid.slice(0, remaining));
  event.target.value = "";
  renderProductImagePreviews();
};
$("pCameraBtn").onclick = () => $("pCamera").click();
$("pGalleryBtn").onclick = () => $("pImage").click();
$("pImage").addEventListener("change", addSelectedProductFiles);
$("pCamera").addEventListener("change", addSelectedProductFiles);
$("productImagePreviews").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-product-image]");
  if (!button) return;
  const [kind, rawIndex] = button.dataset.removeProductImage.split(":");
  const index = Number(rawIndex);
  if (kind === "existing") state.productImages.splice(index, 1);
  if (kind === "file") state.selectedProductFiles.splice(index, 1);
  state.imageUrl = state.productImages[0] || "";
  renderProductImagePreviews();
});
let pendingSpecificationJson = null;
const specsJsonModal = $("pSpecsJsonModal");
function closeSpecsJsonModal() {
  specsJsonModal?.classList.add("hidden");
  pendingSpecificationJson = null;
  $("pSpecsJsonFile").value = "";
  $("pSpecsJsonPreviewWrap").classList.add("hidden");
  $("pSpecsJsonApplyBtn").disabled = true;
  $("pSpecsJsonStatus").textContent = "";
}
$("pSpecsJsonOpenBtn").addEventListener("click", () => {
  specsJsonModal.classList.remove("hidden");
  $("pSpecsJsonFile").focus();
});
["pSpecsJsonCloseBtn","pSpecsJsonCancelBtn"].forEach(id => $(id).addEventListener("click", closeSpecsJsonModal));
specsJsonModal.addEventListener("click", event => { if (event.target === specsJsonModal) closeSpecsJsonModal(); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !specsJsonModal.classList.contains("hidden")) closeSpecsJsonModal(); });
$("pSpecsJsonFile").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  pendingSpecificationJson = null;
  $("pSpecsJsonApplyBtn").disabled = true;
  $("pSpecsJsonPreviewWrap").classList.add("hidden");
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
    $("pSpecsJsonStatus").textContent = "শুধু .json ফাইল নির্বাচন করুন।"; return;
  }
  if (file.size > 1024 * 1024) {
    $("pSpecsJsonStatus").textContent = "JSON ফাইল সর্বোচ্চ ১ MB হতে পারবে।"; return;
  }
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error("JSON-এর Root অবশ্যই Key-Value Object হতে হবে।");
    const flattened = flattenSpecificationJson(parsed);
    if (!Object.keys(flattened).length) throw new Error("JSON ফাইলে কোনো ব্যবহারযোগ্য Key-Value পাওয়া যায়নি।");
    pendingSpecificationJson = flattened;
    $("pSpecsJsonCount").textContent = Object.keys(flattened).length + "টি Specification পাওয়া গেছে";
    $("pSpecsJsonPreview").textContent = JSON.stringify(flattened, null, 2);
    $("pSpecsJsonPreviewWrap").classList.remove("hidden");
    $("pSpecsJsonApplyBtn").disabled = false;
    $("pSpecsJsonStatus").textContent = "JSON সফলভাবে পড়া হয়েছে। Preview যাচাই করে Import করুন।";
  } catch (error) {
    $("pSpecsJsonStatus").textContent = "JSON পড়া যায়নি: " + (error.message || "Invalid JSON");
  }
});
$("pSpecsJsonApplyBtn").addEventListener("click", () => {
  if (!pendingSpecificationJson) return;
  const importedCount = Object.keys(pendingSpecificationJson).length;
  const current = specs($("pSpecs").value);
  const merged = $("pSpecsJsonMode").value === "replace" ? {} : { ...current };
  Object.assign(merged, pendingSpecificationJson);
  $("pSpecs").value = Object.entries(merged).map(([key, value]) => key + "=" + value).join("\n");
  $("pSpecs").dispatchEvent(new Event("input", { bubbles: true }));
  closeSpecsJsonModal();
  window.showAdminToast?.("JSON থেকে " + importedCount + "টি Specification যোগ হয়েছে। Save product চাপলে সংরক্ষিত হবে।", "success");
});

// Full product JSON paste helper: only populates existing form inputs; Firestore save logic is untouched.
const productFullJsonModal = $("productFullJsonModal");
function closeProductFullJsonModal(options = {}) {
  productFullJsonModal?.classList.add("hidden");
  productFullJsonModal?.setAttribute("aria-hidden", "true");
  if (options.clearInput) $("productFullJsonInput").value = "";
  clearAdminModalState("productFullJsonModal");
}
function openProductFullJsonModal() {
  productFullJsonModal?.classList.remove("hidden");
  productFullJsonModal?.setAttribute("aria-hidden", "false");
  pushAdminModalState("productFullJsonModal");
  $("productFullJsonStatus").textContent = "";
  $("productFullJsonInput").focus();
}
$("productFullJsonOpenBtn").addEventListener("click", openProductFullJsonModal);
["productFullJsonCloseBtn", "productFullJsonCancelBtn"].forEach(id => $(id).addEventListener("click", closeProductFullJsonModal));
productFullJsonModal.addEventListener("click", event => {
  if (event.target === productFullJsonModal) closeProductFullJsonModal();
});
$("productFullJsonApplyBtn").addEventListener("click", () => {
  const status = $("productFullJsonStatus");
  try {
    const data = JSON.parse($("productFullJsonInput").value.trim());
    if (!data || Array.isArray(data) || typeof data !== "object") {
      throw new Error("Root অবশ্যই একটি JSON object হতে হবে।");
    }
    const fields = {
      name: "pName", brand: "pBrand", model: "pSku", warranty: "pWarranty",
      price: "pPrice", stock: "pStock", regularPrice: "pOriginal",
      category: "pCategory", subCategory: "pType", badge: "pBadge",
      colors: "pColors", description: "pDescription"
    };
    let applied = 0;
    for (const [key, id] of Object.entries(fields)) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
      const value = data[key];
      if (value === null || typeof value === "object" && !Array.isArray(value)) {
        throw new Error(key + " একটি string/number অথবা colors-এর ক্ষেত্রে array হতে হবে।");
      }
      $(id).value = Array.isArray(value) ? value.join(", ") : String(value);
      $(id).dispatchEvent(new Event("input", { bubbles: true }));
      $(id).dispatchEvent(new Event("change", { bubbles: true }));
      if (key === "stock" && Number.isFinite(Number(value))) $("pInStock").checked = Number(value) > 0;
      applied++;
    }
    if (Object.prototype.hasOwnProperty.call(data, "specifications")) {
      const raw = data.specifications;
      let entries;
      if (raw && typeof raw === "object" && !Array.isArray(raw)) entries = Object.entries(raw);
      else if (typeof raw === "string") {
        entries = raw.split(/\r?\n/).map(line => {
          const at = line.indexOf("=");
          return at < 0 ? null : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
        }).filter(Boolean);
      } else throw new Error("specifications অবশ্যই JSON object অথবা key=value string হতে হবে।");
      const merged = specs($("pSpecs").value);
      for (const [key, value] of entries) {
        if (!String(key).trim()) continue;
        merged[String(key).trim()] = value == null ? "" : String(value);
      }
      $("pSpecs").value = Object.entries(merged).map(([key, value]) => key + "=" + value).join("\n");
      $("pSpecs").dispatchEvent(new Event("input", { bubbles: true }));
      $("pSpecs").dispatchEvent(new Event("change", { bubbles: true }));
      applied++;
    }
    if (!applied) throw new Error("সমর্থিত কোনো product field পাওয়া যায়নি।");
    closeProductFullJsonModal({ clearInput: true });
    window.showAdminToast?.(applied + "টি product field ফর্মে পূরণ হয়েছে। Save product চাপলে স্বাভাবিক নিয়মে সংরক্ষিত হবে।", "success");
  } catch (error) {
    status.textContent = "JSON প্রয়োগ করা যায়নি: " + (error.message || "Invalid JSON");
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && productFullJsonModal && !productFullJsonModal.classList.contains("hidden")) closeProductFullJsonModal();
});

// Accessories Product Database: local JSON templates; no external API or Firestore writes.
let accessoriesDatabase = null;
const accessoriesModal = $("accessoriesDatabaseModal");
const accessoriesSearch = $("accessoriesDatabaseSearch");
const accessoriesCategory = $("accessoriesDatabaseCategory");
const accessoriesItem = $("accessoriesDatabaseItem");
const accessoriesPreview = $("accessoriesDatabasePreview");
function closeAccessoriesDatabase() { accessoriesModal?.classList.add("hidden"); clearAdminModalState("accessoriesDatabaseModal"); }
function renderAccessoriesDatabaseItems() {
  if (!accessoriesDatabase) return;
  const query = accessoriesSearch.value.trim().toLowerCase();
  const category = accessoriesCategory.value;
  const rows = accessoriesDatabase.items.filter(item => (!category || item.category === category) && (!query || [item.name,item.subCategory,item.category,item.id].join(" ").toLowerCase().includes(query)));
  accessoriesItem.replaceChildren(new Option(rows.length ? "পণ্য নির্বাচন করুন" : "কোনো পণ্য পাওয়া যায়নি", ""));
  rows.forEach(item => accessoriesItem.add(new Option(item.name + " — " + item.subCategory, item.id)));
  $("accessoriesDatabaseCount").textContent = rows.length + "টি template পাওয়া গেছে · মোট " + accessoriesDatabase.items.length + "টি";
  accessoriesPreview.textContent = "পণ্য নির্বাচন করুন।";
  $("accessoriesDatabaseApplyBtn").disabled = true;
}
async function openAccessoriesDatabase() {
  accessoriesModal.classList.remove("hidden"); pushAdminModalState("accessoriesDatabaseModal");
  try {
    if (!accessoriesDatabase) {
      const response = await fetch("./accessories-product-database.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Accessories JSON database load failed (" + response.status + ").");
      const data = await response.json();
      if (data.version !== 1 || !Array.isArray(data.categories) || !Array.isArray(data.items)) throw new Error("Database JSON schema is invalid.");
      accessoriesDatabase = data;
      accessoriesCategory.replaceChildren(new Option("সব ক্যাটাগরি", ""));
      data.categories.forEach(category => accessoriesCategory.add(new Option(category.name, category.category)));
    }
    renderAccessoriesDatabaseItems();
  } catch (error) {
    accessoriesPreview.textContent = "ডেটাবেস লোড হয়নি: " + error.message;
    $("accessoriesDatabaseCount").textContent = "Load failed";
  }
}
$("accessoriesDatabaseOpenBtn").addEventListener("click", openAccessoriesDatabase);
["accessoriesDatabaseCloseBtn","accessoriesDatabaseCancelBtn"].forEach(id => $(id).addEventListener("click", closeAccessoriesDatabase));
accessoriesModal.addEventListener("click", event => { if (event.target === accessoriesModal) closeAccessoriesDatabase(); });
accessoriesSearch.addEventListener("input", renderAccessoriesDatabaseItems);
accessoriesCategory.addEventListener("change", renderAccessoriesDatabaseItems);
accessoriesItem.addEventListener("change", () => {
  const item = accessoriesDatabase?.items.find(row => row.id === accessoriesItem.value);
  accessoriesPreview.textContent = item ? JSON.stringify(item.specifications, null, 2) : "পণ্য নির্বাচন করুন।";
  $("accessoriesDatabaseApplyBtn").disabled = !item;
});
$("accessoriesDatabaseApplyBtn").addEventListener("click", () => {
  const item = accessoriesDatabase?.items.find(row => row.id === accessoriesItem.value);
  if (!item) return;
  $("pName").value = item.name;
  $("pCategory").value = item.category;
  $("pType").value = item.subCategory;
  const merged = { ...specs($("pSpecs").value), ...item.specifications };
  $("pSpecs").value = Object.entries(merged).map(([key, value]) => key + "=" + value).join("\n");
  $("pSpecs").dispatchEvent(new Event("input", { bubbles: true }));
  closeAccessoriesDatabase();
  window.showAdminToast?.("Accessories template ফর্মে যোগ হয়েছে। Brand, SKU, দাম, স্টক ও ছবি যাচাই করে Save করুন।", "success");
});
document.addEventListener("keydown", event => { if (event.key === "Escape" && accessoriesModal && !accessoriesModal.classList.contains("hidden")) closeAccessoriesDatabase(); });

$("cancelProduct").onclick = clearForm;
$("productForm").onsubmit = saveProduct;

document.addEventListener("msc:bulk-delete", async (event) => {
  const ids = [...new Set((event.detail?.ids || []).map(String))];
  const targets = state.products.filter((product) => ids.includes(String(product.id)));
  if (!targets.length) return;
  try {
    await deleteDocuments(targets.map((product) => "products/" + product.id));
    state.products = state.products.filter((product) => !ids.includes(String(product.id)));
    render(); msg(targets.length + " selected product(s) deleted from Firestore.");
    document.dispatchEvent(new CustomEvent("msc:products-changed"));
  } catch (error) { msg(error.message || "Selected products could not be deleted.", true); }
});
document.addEventListener("msc:bulk-edit", async (event) => {
  const ids = [...new Set((event.detail?.ids || []).map(String))];
  const targets = state.products.filter((product) => ids.includes(String(product.id)));
  const patch = {};
  if (typeof event.detail?.category === "string" && event.detail.category.trim()) patch.category = event.detail.category.trim();
  if (["published","draft","archived"].includes(event.detail?.productStatus)) patch.productStatus = event.detail.productStatus;
  if (!targets.length || !Object.keys(patch).length) return;
  try {
    await commitDocumentUpdates(
      targets.map((product) => ({ path: "products/" + product.id, data: { ...patch, updatedAt: new Date() } })),
      patch.category ? [patch.category] : []
    );
    targets.forEach((product) => Object.assign(product, patch));
    render(); msg("Selected product information updated.");
    document.dispatchEvent(new CustomEvent("msc:products-changed"));
  } catch (error) { msg(error.message || "Selected products could not be updated.", true); }
});

$("fixMissingProductImagesBtn")?.addEventListener("click", fixMissingProductImages);
$("forceOverwriteAllAutoImagesBtn")?.addEventListener("click", forceOverwriteAllAutoImages);

$("productsTable").onclick = async (event) => {
  const replaceImageButton = event.target.closest("[data-replace-image]");
  if (replaceImageButton) {
    const product = state.products.find((item) => String(item.id) === replaceImageButton.dataset.replaceImage);
    if (!product) return;
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/*";
    picker.hidden = true;
    document.body.append(picker);
    picker.addEventListener("change", async () => {
      const file = picker.files?.[0];
      picker.remove();
      if (!file) return;
      if (!isSupportedProductImageFile(file) || file.size > MAX_PRODUCT_IMAGE_FILE_BYTES) {
        msg("একটি বৈধ Image file দিন, যার আকার ১৫ MB বা তার কম।", true);
        return;
      }
      replaceImageButton.disabled = true;
      replaceImageButton.textContent = "Uploading…";
      try {
        const nextImageUrl = await uploadProductImage(file, (error) => {
          msg("Cloudinary upload ব্যর্থ; Firestore image fallback চেষ্টা হচ্ছে। " + (error?.message || ""), true);
        });
        const currentImages = Array.isArray(product.images) ? product.images.filter(Boolean) : (product.imageUrl ? [product.imageUrl] : []);
        const nextImages = [nextImageUrl, ...currentImages.filter((url) => url !== nextImageUrl)].slice(0, 4);
        await patchDocument("products/" + product.id, { imageUrl: nextImageUrl, images: nextImages, imageSource: "admin-upload", updatedAt: new Date() });
        product.imageUrl = nextImageUrl;
        product.images = nextImages;
        product.imageSource = "admin-upload";
        render();
        msg("Product image successfully replaced and saved.");
        document.dispatchEvent(new CustomEvent("msc:products-changed"));
      } catch (error) {
        msg(error.message || "Product image could not be replaced.", true);
      } finally {
        replaceImageButton.disabled = false;
        replaceImageButton.textContent = "Replace image";
      }
    }, { once: true });
    picker.click();
    return;
  }
  const editButton = event.target.closest("[data-edit]");
  const stockButton = event.target.closest("[data-stock]");
  const deleteButton = event.target.closest("[data-del]");
  if (stockButton) {
    const product = state.products.find((item) => String(item.id) === stockButton.dataset.stock);
    if (!product) return;
    const nextInStock = !isProductInStock(product);
    try {
      await patchDocument("products/" + product.id, { inStock: nextInStock, updatedAt: new Date() });
      product.inStock = nextInStock;
      render();
      msg(nextInStock ? "Product marked In Stock." : "Product marked Out of Stock.");
    } catch (error) { msg(error.message || "Stock status could not be updated.", true); }
    return;
  }
  if (editButton) {
    const product = state.products.find((item) => String(item.id) === editButton.dataset.edit);
    if (product) edit(product);
  }
  if (deleteButton && confirm("Delete product?")) {
    const product = state.products.find((item) => String(item.id) === deleteButton.dataset.del);
    if (!product) return;
    try {
      await deleteDocument("products/" + deleteButton.dataset.del);
      state.products = state.products.filter((item) => String(item.id) !== String(product.id));
      render();
      document.dispatchEvent(new CustomEvent("msc:products-changed"));
      msg("Product deleted.");
    } catch (error) {
      msg(error.message, true);
    }
  }
};

$("orderFilterTabs").onclick = (event) => {
  const button = event.target.closest("[data-order-filter]");
  if (!button) return;
  state.orderFilter = button.dataset.orderFilter;
  render();
};

$("repairFilterTabs").onclick = (event) => {
  const button = event.target.closest("[data-repair-filter]");
  if (!button) return;
  state.repairFilter = button.dataset.repairFilter;
  render();
};

$("ordersTable").onclick = async (event) => {
  const viewButton = event.target.closest("[data-view-order]");
  if (viewButton) { showOrderDetails(viewButton.dataset.viewOrder); return; }
  const deleteButton = event.target.closest("[data-delete-order]");
  if (deleteButton) { await deleteOrder(deleteButton.dataset.deleteOrder); return; }
  const button = event.target.closest("[data-pay]");
  if (button) pay(button.dataset.id, button.dataset.pay);
};

async function deleteOrder(orderId) {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return;
  if (!confirm("আপনি কি নিশ্চিতভাবে এই অর্ডারটি স্থায়ীভাবে ডিলিট করতে চান?")) return;
  const paths = ["orders/" + order.id];
  if (order.userId) paths.push("users/" + order.userId + "/orders/" + order.id);
  try {
    // Restore inventory and remove both order copies atomically to avoid lost stock updates.
    const orderRef = doc(realtimeDb, "orders", order.id);
    await runTransaction(realtimeDb, async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      const latest = snapshot.exists() ? snapshot.data() : order;
      const totals = new Map();
      if (latest.stockDeducted === true && latest.stockRestored !== true) {
        for (const item of orderLineItems(latest)) {
          const productId = item.productId ?? item.id ?? item.productID;
          const quantity = Number(item.quantity ?? item.qty ?? item.count ?? 1);
          if (productId === undefined || productId === null || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
          const key = String(productId);
          totals.set(key, (totals.get(key) || 0) + quantity);
        }
      }
      const productRefs = [...totals.keys()].map((id) => doc(realtimeDb, "products", id));
      const productSnapshots = [];
      for (const ref of productRefs) productSnapshots.push(await transaction.get(ref));
      productSnapshots.forEach((productSnapshot, index) => {
        if (!productSnapshot.exists()) return;
        const product = productSnapshot.data();
        const quantity = totals.get([...totals.keys()][index]);
        const stock = Math.max(0, Number(product.stockQuantity ?? product.stock ?? 0)) + quantity;
        transaction.update(productRefs[index], {
          stockQuantity: stock, stock, inStock: stock > 0, updatedAt: new Date()
        });
      });
      transaction.delete(orderRef);
      const userId = latest.userId || order.userId;
      if (userId) transaction.delete(doc(realtimeDb, "users", userId, "orders", order.id));
    });
    state.orders = state.orders.filter((item) => item.id !== orderId);
    closeOrderDetails();
    render();
    msg("Order deleted from Firestore.");
  } catch (error) {
    msg(error.message || "Order could not be deleted.", true);
  }
}

async function loadMoreProducts() {
  if (state.productsLoadingMore || !state.productsHasMore || !state.productsCursor) return;
  state.productsLoadingMore = true;
  render();
  try {
    const page = await listNextProductsPage(state.productsCursor);
    const byId = new Map(state.products.map((product) => [String(product.id), product]));
    page.rows.forEach((product) => byId.set(String(product.id), product));
    state.products = [...byId.values()];
    if (page.rows.length) state.productsCursor = page.rows.at(-1).ref.path;
    state.productsHasMore = page.hasMore;
  } catch (error) {
    const status = $("loadMoreProductsStatus");
    if (status) status.textContent = error.message || "আরো পণ্য লোড করা যায়নি।";
    msg(error.message || "More products could not be loaded.", true);
  } finally {
    state.productsLoadingMore = false;
    render();
  }
}

async function loadMoreOrders() {
  if (state.ordersLoadingMore || !state.ordersHasMore || !state.ordersCursor) return;
  state.ordersLoadingMore = true;
  render();
  try {
    const page = await listNextOrdersPage(state.ordersCursor);
    const byId = new Map(state.orders.map((order) => [order.id, order]));
    page.rows.forEach((order) => byId.set(order.id, order));
    state.orders = [...byId.values()];
    if (page.rows.length) state.ordersCursor = page.rows.at(-1);
    state.ordersHasMore = page.hasMore;
    render();
  } catch (error) {
    msg(error.message || "More orders could not be loaded.", true);
  } finally {
    state.ordersLoadingMore = false;
    render();
  }
}

async function loadMoreRepairOrders() {
  if (state.repairsLoadingMore || !state.repairsHasMore || !state.repairsCursor) return;
  state.repairsLoadingMore = true;
  render();
  try {
    const rows = await listNextRepairOrdersPage(state.repairsCursor);
    const byPath = new Map(state.repairs.map((repair) => [repair.ref.path, repair]));
    rows.forEach((repair) => byPath.set(repair.ref.path, repair));
    state.repairs = [...byPath.values()];
    if (rows.length) state.repairsCursor = rows.at(-1).ref.path;
    state.repairsHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
    render();
  } catch (error) {
    msg(error.message || "More repair bookings could not be loaded.", true);
  } finally {
    state.repairsLoadingMore = false;
    render();
  }
}

function showCustomerDetails(uid) {
  const customer = state.customers.find((item) => item.id === uid);
  if (!customer) return;
  const orders = state.orders.filter((order) => order.userId === uid || order.customerUid === uid);
  const repairs = state.repairs.filter((repair) => repair.ref?.path?.split("/")[1] === uid || repair.userId === uid);
  const addresses = Array.isArray(customer.addresses) ? customer.addresses : [];
  const savedAddresses = Array.isArray(customer.savedAddresses) ? customer.savedAddresses : [];
  const wishlistIds = Array.isArray(customer.wishlistIds) ? customer.wishlistIds : [];
  const formatDate = (value) => value instanceof Date ? value.toLocaleString() : (value ? String(value) : "—");
  const addressRows = [
    ...addresses.map((address) => '<li>' + esc(address) + '</li>'),
    ...savedAddresses.map((address) => {
      const item = address && typeof address === "object" ? address : { details: address };
      return '<li>' + esc([item.name, item.phone, item.district, item.thana, item.details].filter(Boolean).join(" · ")) + '</li>';
    }),
  ];
  const orderRows = orders.map((order) =>
    '<li><b>' + esc(order.orderId || order.id) + '</b> · ' + esc(getOrderStatus(order)) +
    ' · ' + esc(order.paymentStatus || "Payment status unavailable") + ' · ৳' + esc(order.total ?? "—") + '</li>'
  ).join("");
  const repairRows = repairs.map((repair) =>
    '<li><b>' + esc(repair.orderId || repair.id || repair.ref?.path) + '</b> · ' +
    esc(repair.status || repair.trackingStatus || "Pending") + ' · ' +
    esc([repair.deviceBrand, repair.deviceModel].filter(Boolean).join(" ") || "Device not specified") + '</li>'
  ).join("");
  const modal = $("orderDetailsModal");
  modal.dataset.orderId = "";
  modal.dataset.customerUid = uid;
  $("orderDetailsTitle").textContent = "Customer details";
  $("orderDetailsContent").innerHTML =
    '<div class="order-detail-grid">' +
    '<div><small>Customer UID</small><b>' + esc(customer.id) + '</b></div>' +
    '<div><small>Email / Login</small><b>' + esc(customer.email || "—") + '</b></div>' +
    '<div><small>Profile created</small><b>' + esc(formatDate(customer.createdAt)) + '</b></div>' +
    '<div><small>Last profile update</small><b>' + esc(formatDate(customer.updatedAt)) + '</b></div>' +
    '<div><small>Orders loaded</small><b>' + orders.length + '</b></div>' +
    '<div><small>Repairs loaded</small><b>' + repairs.length + '</b></div>' +
    '<div><small>Wishlist products</small><b>' + wishlistIds.length + '</b></div></div>' +
    '<h3>Edit customer profile</h3><div class="form-grid">' +
    '<div><label for="mscCustomerName">Customer name</label><input id="mscCustomerName" data-customer-name value="' + esc(customer.name || "") + '" maxlength="120"></div>' +
    '<div><label for="mscCustomerPhone">Phone number</label><input id="mscCustomerPhone" data-customer-phone value="' + esc(customer.phone || "") + '" inputmode="tel" maxlength="11"></div>' +
    '<div class="full"><small class="muted">Email is the Firebase Authentication login and is shown read-only here.</small></div></div>' +
    '<div class="toolbar" style="margin:10px 0"><button type="button" class="primary" data-save-customer>Save Profile Changes</button> ' +
    whatsappButton(customer.phone, customerUpdateMessage("Customer", customer.name, uid, "Profile update")) + '</div>' +
    '<h3>Order history in current session</h3>' +
    (orderRows ? '<ul>' + orderRows + '</ul>' : '<p class="muted">No loaded orders found for this customer.</p>') +
    '<h3>Repair history in current session</h3>' +
    (repairRows ? '<ul>' + repairRows + '</ul>' : '<p class="muted">No loaded repair bookings found for this customer.</p>') +
    '<h3>Saved addresses</h3>' +
    (addressRows.length ? '<ul>' + addressRows.join("") + '</ul>' : '<p class="muted">No saved addresses on this profile.</p>') +
    '<p class="notice">Order and repair history above includes only records already loaded in this Admin Panel session. Profile edits do not change the Firebase Authentication email or account credentials.</p>';
  openAdminModal("orderDetailsModal");
}

async function loadMoreCustomers() {
  if (state.customersLoadingMore || !state.customersHasMore || !state.customersCursor) return;
  state.customersLoadingMore = true;
  render();
  try {
    const rows = await listNextCustomersPage(state.customersCursor);
    const byId = new Map(state.customers.map((customer) => [customer.id, customer]));
    rows.forEach((customer) => byId.set(customer.id, customer));
    state.customers = [...byId.values()];
    if (rows.length) state.customersCursor = rows.at(-1).ref.path;
    state.customersHasMore = rows.length >= ADMIN_STATE_READ_LIMIT;
    render();
  } catch (error) {
    msg(error.message || "More customers could not be loaded.", true);
  } finally {
    state.customersLoadingMore = false;
    render();
  }
}

$("customersTable").onclick = async (event) => {
  const viewButton = event.target.closest("[data-view-customer]");
  if (viewButton) {
    showCustomerDetails(viewButton.dataset.viewCustomer);
    return;
  }
  const button = event.target.closest("[data-delete-customer]");
  if (!button) return;
  const uid = button.dataset.deleteCustomer;
  if (!uid || !confirm("শুধু users/" + uid + " প্রোফাইল ডকুমেন্টটি মুছে যাবে। Firebase Authentication অ্যাকাউন্ট, অর্ডার, রিপেয়ার বুকিং বা nested collection মুছবে না। চালিয়ে যাবেন?")) return;
  try {
    await deleteDocument("users/" + uid);
    state.customers = state.customers.filter((item) => item.id !== uid);
    render();
    msg("Only the customer profile document was deleted. Firebase Authentication, orders, repairs and nested subcollections remain unchanged.");
  } catch (error) {
    msg(error.message || "Customer record could not be deleted.", true);
  }
};

$("loadMoreOrdersBtn").onclick = () => { void loadMoreOrders(); };
$("loadMoreCustomersBtn").onclick = () => { void loadMoreCustomers(); };
$("loadMoreRepairsBtn").onclick = () => { void loadMoreRepairOrders(); };

let imagePreviewZoom = 1;
function setImagePreviewZoom(value) {
  imagePreviewZoom = Math.min(4, Math.max(1, value));
  $("imagePreviewTarget").style.transform = "scale(" + imagePreviewZoom + ")";
  $("imageZoomLabel").textContent = Math.round(imagePreviewZoom * 100) + "%";
}
function openImagePreview(source, altText = "Image preview") {
  if (!source || typeof source !== "string") return;
  const normalizedSource = source.toLowerCase();
  if (!normalizedSource.startsWith("data:image/") && !normalizedSource.startsWith("http://") && !normalizedSource.startsWith("https://") && !source.startsWith("/")) return;
  const modal = $("imagePreviewModal");
  $("imagePreviewTarget").src = source;
  $("imagePreviewTarget").alt = altText || "Image preview";
  setImagePreviewZoom(1);
  pushAdminModalState("imagePreviewModal");
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}
function closeImagePreview() {
  const modal = $("imagePreviewModal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  $("imagePreviewTarget").removeAttribute("src");
  setImagePreviewZoom(1);
  clearAdminModalState("imagePreviewModal");
}
$("imagePreviewClose").addEventListener("click", closeImagePreview);
$("imageZoomIn").addEventListener("click", () => setImagePreviewZoom(imagePreviewZoom + 0.25));
$("imageZoomOut").addEventListener("click", () => setImagePreviewZoom(imagePreviewZoom - 0.25));
$("imageZoomReset").addEventListener("click", () => setImagePreviewZoom(1));
document.addEventListener("click", (event) => {
  const image = event.target.closest("img.preview, .product-image-preview img, .order-item-image img");
  const trigger = event.target.closest("[data-image-preview]");
  if (!image && !trigger) return;
  const source = trigger?.dataset.imagePreview || image?.currentSrc || image?.src || "";
  const alt = trigger?.getAttribute("aria-label") || image?.alt || "Image preview";
  const link = image?.closest("a");
  if (link) {
    event.preventDefault();
    event.stopPropagation();
  }
  event.preventDefault();
  openImagePreview(source, alt);
});
$("imagePreviewModal").addEventListener("click", (event) => {
  if (event.target === $("imagePreviewModal")) closeImagePreview();
});
$("repairDetailsModal").addEventListener("click", (event) => {
  if (event.target.matches("[data-repair-modal-close]") || event.target === $("repairDetailsModal")) closeRepairDetails();
});
$("orderDetailsModal").addEventListener("click", async (event) => {
  const saveCustomerButton = event.target.closest("[data-save-customer]");
  if (saveCustomerButton) {
    const modal = $("orderDetailsModal");
    const uid = modal.dataset.customerUid;
    const customer = state.customers.find((item) => item.id === uid);
    const name = modal.querySelector("[data-customer-name]")?.value.trim() || "";
    const phone = modal.querySelector("[data-customer-phone]")?.value.trim() || "";
    if (!customer || !uid) return;
    if (!name) { msg("Customer name is required.", true); return; }
    if (phone && !/^01[3-9]\d{8}$/.test(phone)) { msg("Enter a valid 11-digit Bangladesh mobile number.", true); return; }
    saveCustomerButton.disabled = true;
    try {
      await patchDocument("users/" + uid, { name, phone, updatedAt: new Date() });
      Object.assign(customer, { name, phone, updatedAt: new Date() });
      render();
      showCustomerDetails(uid);
      msg("Customer profile updated.");
    } catch (error) {
      msg(error.message || "Customer profile could not be updated.", true);
    } finally {
      saveCustomerButton.disabled = false;
    }
    return;
  }
  if (event.target.matches("[data-modal-close]")) closeOrderDetails();
  if (event.target.closest("[data-print-invoice]")) {
    const order = state.orders.find((item) => item.id === $("orderDetailsModal").dataset.orderId);
    if (order) printOrderInvoice(order);
    return;
  }
  if (event.target.closest("[data-modal-delete-order]")) {
    await deleteOrder($("orderDetailsModal").dataset.orderId);
    return;
  }
  const statusButton = event.target.closest("[data-modal-order-status]");
  if (statusButton) updateOrderStatusFromModal(statusButton.dataset.modalOrderStatus);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("imagePreviewModal").classList.contains("hidden")) { closeImagePreview(); return; }
  if (!$("orderDetailsModal").classList.contains("hidden")) { closeOrderDetails(); return; }
  if (!$("repairDetailsModal").classList.contains("hidden")) { closeRepairDetails(); return; }
  if (!$("smartBulkImportModal").classList.contains("hidden")) closeBulkImporter();
});
$("ordersTable").onchange = async (event) => {
  const select = event.target.closest("[data-order]");
  if (!select) return;
  const order = state.orders.find((item) => item.id === select.dataset.order);
  if (!order) return;
  try {
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    await applyOrderPatch(order, {
      status: select.value,
      trackingStatus: select.value,
      statusHistory: [...history, { status: select.value, note: "Status updated by admin", at: Date.now() }],
      viewedByAdmin: true,
      updatedAt: new Date(),
    });
    order.status = select.value;
    order.trackingStatus = select.value;
    if (select.value === "Cancelled") order.stockRestored = true;
    order.viewedByAdmin = true;
    order.statusHistory = [...history, { status: select.value, note: "Status updated by admin", at: Date.now() }];
    render();
    msg("Order updated.");
  } catch (error) {
    msg(error.message, true);
  }
};

$("repairsTable").onclick = async (event) => {
  const viewButton = event.target.closest("[data-view-repair]");
  if (viewButton) {
    const repair = state.repairs.find((item) => item.ref.path === viewButton.dataset.viewRepair);
    showRepairDetails(viewButton.dataset.viewRepair);
    return;
  }
  const button = event.target.closest("[data-repair-save]");
  if (!button) return;
  const rowElement = button.closest("tr");
  const estimatedInput = rowElement.querySelector("[data-repair-estimated]");
  const finalInput = rowElement.querySelector("[data-repair-final]");
  const noteInput = rowElement.querySelector("[data-repair-note]");
  const estimatedCost = estimatedInput.value.trim() === "" ? null : Number(estimatedInput.value);
  const finalCost = finalInput.value.trim() === "" ? null : Number(finalInput.value);
  if ([estimatedCost, finalCost].some((value) => value !== null && (!Number.isFinite(value) || value < 0))) { msg("Repair cost must be a valid non-negative amount.", true); return; }
  try {
    await patchDocument(button.dataset.repairSave, { estimatedCost, finalCost, technicianNote: noteInput.value.trim(), updatedAt: new Date() });
    const repair = state.repairs.find((item) => item.ref.path === button.dataset.repairSave);
    if (repair) Object.assign(repair, { estimatedCost, finalCost, technicianNote: noteInput.value.trim() });
    msg("Repair cost and technician note saved.");
  } catch (error) { msg(error.message || "Repair details could not be saved.", true); }
};

$("repairsTable").onchange = async (event) => {
  const select = event.target.closest("[data-repair-path]");
  if (!select) return;
  try {
    const repair = state.repairs.find((item) => item.ref.path === select.dataset.repairPath);
    const history = Array.isArray(repair?.statusHistory) ? repair.statusHistory : [];
    await patchDocument(select.dataset.repairPath, {
      status: select.value,
      trackingStatus: select.value,
      statusHistory: [...history, { status: select.value, note: "Repair status updated by admin", at: Date.now() }],
      viewedByAdmin: true,
      updatedAt: new Date(),
    });
    if (repair) {
      repair.status = select.value;
      repair.trackingStatus = select.value;
      repair.viewedByAdmin = true;
      repair.statusHistory = [...history, { status: select.value, note: "Repair status updated by admin", at: Date.now() }];
    }
    render();
    msg("Repair booking updated.");
  } catch (error) {
    msg(error.message, true);
  }
};

function showFeedbackReply(path) {
  const question = state.questions.find((item) => item.ref.path === path);
  if (!question || !path.startsWith("products/")) return;
  const modal = $("orderDetailsModal");
  modal.dataset.orderId = "";
  modal.dataset.feedbackPath = path;
  $("orderDetailsTitle").textContent = "Reply to product question";
  $("orderDetailsContent").innerHTML =
    '<div class="order-detail-grid">' +
    '<div><small>Product ID</small><b>' + esc(question.productId || "—") + '</b></div>' +
    '<div><small>Customer</small><b>' + esc(question.userName || question.userId || "—") + '</b></div>' +
    '<div class="full"><small>Question</small><b>' + esc(question.message || "—") + '</b></div>' +
    '<div class="full"><label for="feedbackReplyInput">Admin answer</label><textarea id="feedbackReplyInput" rows="4" maxlength="2000" placeholder="Write a helpful answer…">' + esc(question.answer || "") + '</textarea></div>' +
    '<div class="full toolbar"><button type="button" class="primary" id="saveFeedbackReplyBtn">Save reply</button><span id="feedbackReplyStatus" class="muted" role="status" aria-live="polite"></span></div></div>';
  openAdminModal("orderDetailsModal");
  $("saveFeedbackReplyBtn").onclick = () => { void saveFeedbackReply(); };
}

async function saveFeedbackReply() {
  const modal = $("orderDetailsModal");
  const path = modal.dataset.feedbackPath;
  const answer = $("feedbackReplyInput")?.value.trim() || "";
  if (!path || !path.startsWith("products/") || !answer) {
    msg("Write an answer before saving.", true);
    return;
  }
  const button = $("saveFeedbackReplyBtn");
  if (button) button.disabled = true;
  const status = $("feedbackReplyStatus");
  if (status) status.textContent = "Saving…";
  try {
    const answeredAt = new Date();
    await patchDocument(path, { answer, answeredAt, answeredBy: state.user.uid });
    state.questions = state.questions.map((item) => item.ref.path === path
      ? { ...item, answer, answeredAt, answeredBy: state.user.uid }
      : item);
    render();
    closeOrderDetails();
    msg("Reply saved. It will appear in the customer app.");
  } catch (error) {
    if (button) button.disabled = false;
    if (status) status.textContent = error.message || "Could not save reply.";
    msg(error.message, true);
  }
}

async function loadMoreFeedback(collectionId) {
  if (!["reviews", "questions"].includes(collectionId)) return;
  const loadingKey = collectionId + "LoadingMore";
  const hasMoreKey = collectionId + "HasMore";
  const cursorKey = collectionId + "Cursor";
  if (state[loadingKey] || !state[hasMoreKey] || !state[cursorKey]) return;
  state[loadingKey] = true;
  render();
  try {
    const rows = await listNextFeedbackPage(collectionId, state[cursorKey]);
    const current = state[collectionId];
    const byPath = new Map(current.map((item) => [item.ref.path, item]));
    rows.forEach((item) => byPath.set(item.ref.path, item));
    state[collectionId] = [...byPath.values()];
    if (rows.length) state[cursorKey] = rows.at(-1).ref.path;
    state[hasMoreKey] = rows.length >= ADMIN_STATE_READ_LIMIT;
    render();
  } catch (error) {
    msg(error.message || "More feedback could not be loaded.", true);
  } finally {
    state[loadingKey] = false;
    render();
  }
}

$("feedbackTable").onclick = async (event) => {
  const replyButton = event.target.closest("[data-reply-feedback]");
  if (replyButton) {
    showFeedbackReply(replyButton.dataset.replyFeedback);
    return;
  }
  const button = event.target.closest("[data-feedback]");
  if (!button) return;
  const item = [...state.reviews, ...state.questions].find((entry) => entry.ref.path === button.dataset.feedback);
  const kind = item?.kind || (state.questions.some((entry) => entry.ref.path === button.dataset.feedback) ? "Question" : "Review");
  const deleteWarning = kind === "Review" ? " Product rating summary is not recalculated by this delete action." : "";
  if (!confirm("Delete this " + kind.toLowerCase() + " document permanently? The customer account and related orders/repairs will remain unchanged." + deleteWarning)) return;
  try {
    await deleteDocument(button.dataset.feedback);
    state.reviews = state.reviews.filter((entry) => entry.ref.path !== button.dataset.feedback);
    state.questions = state.questions.filter((entry) => entry.ref.path !== button.dataset.feedback);
    render();
    msg("Feedback document deleted.");
  } catch (error) {
    msg(error.message, true);
  }
};

$("loadMoreProductsBtn")?.addEventListener("click", () => { void loadMoreProducts(); });
$("loadMoreReviewsBtn").onclick = () => { void loadMoreFeedback("reviews"); };
$("loadMoreQuestionsBtn").onclick = () => { void loadMoreFeedback("questions"); };

$("exportOrdersBtn").onclick = () => exportCsv("mobile-support-centre-orders.csv", ["Order ID","Customer Name","Phone","Email","Address","Payment Method","Payment Sender Phone","Transaction ID","Payment Status","Order Status","Total","Created At"], state.orders.map((order) => [order.orderId || order.id, order.customerName || order.name, order.customerPhone || order.phone, order.customerEmail, [order.shippingAddress, order.city, order.postalCode].filter(Boolean).join(", "), order.paymentMethod, order.paymentSenderPhone, order.transactionId, order.paymentStatus, order.status, order.total, order.createdAt instanceof Date ? order.createdAt.toISOString() : order.createdAt]));
$("exportCustomersBtn").onclick = () => exportCsv("mobile-support-centre-customers.csv", ["UID","Name","Email","Phone","Created At"], state.customers.map((customer) => [customer.id, customer.name, customer.email, customer.phone, customer.createdAt instanceof Date ? customer.createdAt.toISOString() : customer.createdAt]));

$("langBtn").onclick = () => {
  state.lang = state.lang === "en" ? "bn" : "en";
  localStorage.setItem("msc-lang", state.lang);
  prefs();
};
$("languageSelect").onchange = (event) => {
  state.lang = event.target.value;
  localStorage.setItem("msc-lang", state.lang);
  prefs();
};
$("themeBtn").onclick = () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  localStorage.setItem("msc-theme", state.theme);
  prefs();
};
$("appearanceSelect").onchange = (event) => {
  state.theme = event.target.value;
  localStorage.setItem("msc-theme", state.theme);
  prefs();
};

initializeAdminHistory();
prefs();
page("dashboard");
