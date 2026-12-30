const DEFAULTS = {
  banners: [],
  notice: { enabled: false, text: "", color: "#f59e0b" },
  categories: ["Smartphones", "Audio", "Charging", "Cases", "Repair Parts"].map((name) => ({ name, active: true })),
  brands: [],
  checkout: { bkashEnabled: true, bkashAccountType: "personal", bkashNumber: "01789106501", nagadEnabled: true, nagadNumber: "01847663254", rocketEnabled: false, rocketMerchantNumber: "", codEnabled: true, pekuaDelivery: 0, outsideDelivery: 0, minimumOrder: 0 },
  coupons: [],
  store: { name: "Mobile Support Centre", ownerName: "Faizur Rahman Fahim", address: "S.D Arfa Center, Alhaj Kabir Ahmed Chowdhury Bazar, Pekua Pourashava, Pekua, Cox's Bazar, 1st Floor, Shop #39", email: "mobilesupportcenter00@gmail.com", phone: "01789106501", whatsapp: "01789106501", mapsUrl: "https://www.google.com/maps/search/?api=1&query=S.D+Arfa+Center+Alhaj+Kabir+Ahmed+Chowdhury+Bazar+Pekua+Cox%27s+Bazar", openingHours: "সকাল ৯টা – রাত ১০টা" },
  maintenance: { enabled: false, message: "মেইনটেন্যান্স চলছে, কিছুক্ষণ পর চেষ্টা করুন" },
  appUpdate: { versionName: "", versionCode: 0, downloadUrl: "", forceUpdate: false },
  notifications: { telegramWorkerUrl: "" },
};
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const clone = (value) => JSON.parse(JSON.stringify(value));

function encodeValue(value) {
  if (value === null) return { nullValue: "NULL_VALUE" };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  throw new Error("Unsupported setting value.");
}
function encodeFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encodeValue(value)]));
}
function decodeValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, item]) => [key, decodeValue(item)]));
  return null;
}
function mergeDefaults(value) {
  const result = clone(DEFAULTS);
  for (const key of Object.keys(result)) {
    if (value && value[key] !== undefined) {
      result[key] = key === "categories" || key === "brands" || key === "banners" || key === "coupons"
        ? value[key]
        : { ...result[key], ...(value[key] || {}) };
    }
  }
  return result;
}

export function initAppControl(auth, config, databaseId) {
  const root = $("appControlRoot");
  if (!root || root.dataset.initialized === "true") return;
  root.dataset.initialized = "true";
  const documentsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
  const docPath = "app_config/store_settings";
  let settings = clone(DEFAULTS);
  let exists = false;
  let busy = false;
  window.getMscTelegramWorkerUrl = () => String(settings.notifications?.telegramWorkerUrl || "").trim();
  let pendingToastType = "success";

  // Capture action intent before delegated handlers persist the change.
  root.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.matches("[data-banner-delete],[data-category-delete],[data-brand-delete],[data-coupon-delete]")) pendingToastType = "danger";
    else if (target.matches("[data-banner-edit],[data-banner-toggle],[data-category-save],[data-category-toggle],[data-brand-save],[data-brand-toggle],[data-coupon-edit],[data-coupon-toggle]")) pendingToastType = "update";
    else pendingToastType = "success";
  }, true);

  function status(message, error = false) {
    const el = $("appControlStatus");
    if (el) { el.textContent = message; el.style.color = error ? "#ff8585" : ""; }
    const text = String(message || "");
    if (error) window.showAdminToast?.(text, "danger");
    else if (/সংরক্ষিত|save হয়নি|যোগ হয়েছে|পরিবর্তন হয়েছে|মুছে|saved|deleted|updated/i.test(text)) {
      window.showAdminToast?.(text, pendingToastType);
      pendingToastType = "success";
    }
  }
  async function request(path, options = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error("অ্যাডমিন সেশন পাওয়া যায়নি। আবার লগইন করুন।");
    const token = await user.getIdToken();
    const response = await fetch(path.startsWith(":") ? documentsUrl + path : documentsUrl + "/" + path, {
      method: options.method || "GET",
      headers: { Authorization: "Bearer " + token, ...(options.body ? { "Content-Type": "application/json" } : {}) },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    if (!response.ok) {
      let detail = "";
      try { detail = (await response.json()).error?.message || ""; } catch {}
      throw new Error(detail || `Firestore request failed (${response.status}).`);
    }
    return response.status === 204 ? null : response.json();
  }
  async function load() {
    try {
      const doc = await request(docPath);
      const fields = Object.fromEntries(Object.entries(doc.fields || {}).map(([key, value]) => [key, decodeValue(value)]));
      settings = mergeDefaults(fields);
      exists = true;
      render();
      status("সেটিংস Firestore থেকে লোড হয়েছে।");
    } catch (error) {
      if (String(error.message).includes("(404)") || String(error.message).toLowerCase().includes("not found")) {
        settings = clone(DEFAULTS); exists = false; render();
        status("এখনো কোনো App Control সেটিংস নেই। প্রথমবার Save করলে app_config/store_settings তৈরি হবে।");
      } else {
        render();
        status("সেটিংস পড়া যায়নি: " + error.message + " — Firestore Rules-এ admin-only app_config access প্রয়োজন।", true);
      }
    }
  }
  async function save() {
    if (busy) return "Another App Control save is already in progress.";
    busy = true;
    const button = $("saveAppControl");
    if (button) button.disabled = true;
    try {
      const fields = encodeFields({ ...settings, updatedAt: new Date().toISOString(), updatedBy: auth.currentUser?.uid || "" });
      const write = {
        update: { name: documentsUrl.replace("https://firestore.googleapis.com/v1/", "") + "/" + docPath, fields },
        updateMask: { fieldPaths: Object.keys(fields) },
        ...(!exists ? { currentDocument: { exists: false } } : { currentDocument: { exists: true } }),
      };
      await request(":commit", { method: "POST", body: { writes: [write] } });
      exists = true;
      status("সেটিংস Firestore-এ সংরক্ষিত হয়েছে।");
      return "";
    } catch (error) {
      return error.message || "Unknown Firestore error";
    } finally {
      busy = false;
      if (button) button.disabled = false;
    }
  }

  function render() {
    root.innerHTML = `
      <div class="section-head"><div><h2>App Control & Store Settings</h2><p class="muted">Customer App configuration · Firestore: app_config/store_settings</p></div><button id="reloadAppControl">Reload</button></div>
      <div class="notice">এই সেটিংস Firestore-এ সংরক্ষিত হবে এবং Customer Android App-এর Store Information, Contact ও Map লিংকে প্রয়োগ হবে।</div>
      <section class="glass card"><h3>১. Home Banner & Offers</h3>
        <div class="form-grid"><div><label>Banner Title</label><input id="bannerTitle" maxlength="100"></div><div><label>Subtitle</label><input id="bannerSubtitle" maxlength="180"></div><div><label>Button Text</label><input id="bannerButton" maxlength="50"></div><div><label>Banner Image (Cloudinary / Base64)</label><input id="bannerImage" type="file" accept="image/*"></div></div>
        <div class="toolbar"><button id="addBanner" class="primary">Add Banner</button></div><div id="bannerList"></div>
      </section>
      <section class="glass card"><h3>২. Live Notice / Announcement</h3>
        <label><input id="noticeEnabled" type="checkbox" style="width:auto"> Notice bar চালু</label><label>Notice Text</label><textarea id="noticeText" maxlength="300"></textarea><label>Notice Color</label><input id="noticeColor" type="color" style="max-width:100px"></section>
      <section class="glass card"><h3>৩. Category Manager</h3><div class="toolbar"><input id="newCategory" placeholder="নতুন Category name" style="max-width:300px"><button id="addCategory" class="primary">Add Category</button></div><div id="categoryList"></div></section>
      <section class="glass card"><h3>৪. Brand Manager</h3><div class="toolbar"><input id="newBrand" placeholder="নতুন Brand name" maxlength="60" style="max-width:300px"><button id="addBrand" class="primary">Add Brand</button></div><div id="brandList"></div></section>
      <section class="glass card"><h3>৫. Payment & Checkout</h3>
        <div class="form-grid"><div><label><input id="bkashEnabled" type="checkbox" style="width:auto"> bKash চালু</label><label>bKash Account Type</label><select id="bkashAccountType"><option value="personal">Personal</option><option value="merchant">Merchant</option></select><label>bKash Number</label><input id="bkashNumber" inputmode="tel"></div>
        <div><label><input id="nagadEnabled" type="checkbox" style="width:auto"> Nagad চালু</label><label>Nagad Number</label><input id="nagadNumber" inputmode="tel"></div>
        <div><label><input id="rocketEnabled" type="checkbox" style="width:auto"> Rocket চালু</label><label>Rocket Merchant Number</label><input id="rocketMerchantNumber" inputmode="tel" autocomplete="off"></div>
        <div><label><input id="codEnabled" type="checkbox" style="width:auto"> Cash on Delivery চালু</label></div>
        <div><label>পেকুয়ার ভেতরে Delivery Charge (৳)</label><input id="pekuaDelivery" type="number" min="0" step="1"></div>
        <div><label>কক্সবাজার / বাইরের Delivery Charge (৳)</label><input id="outsideDelivery" type="number" min="0" step="1"></div>
        <div><label>Minimum Order Amount (৳)</label><input id="minimumOrder" type="number" min="0" step="1"></div></div>
      </section>
      <section class="glass card"><h3>৬. Discount & Promo Codes</h3>
        <div class="form-grid"><div><label>Coupon Code</label><input id="couponCode" maxlength="30"></div><div><label>Discount Type</label><select id="couponType"><option value="amount">Fixed ৳</option><option value="percent">Percentage %</option></select></div><div><label>Discount Value</label><input id="couponValue" type="number" min="0.01" step="0.01"></div><div><label>Expiry Date</label><input id="couponExpiry" type="date"></div></div>
        <div class="toolbar"><button id="addCoupon" class="primary">Add Coupon</button></div><div id="couponList"></div>
      </section>
      <section class="glass card"><h3>৭. Store Information</h3>
        <div class="form-grid"><div><label>Store Name</label><input id="storeName"></div><div><label>Owner Name</label><input id="storeOwnerName"></div><div><label>Business Email</label><input id="storeEmail" type="email"></div><div><label>Helpline Number</label><input id="storePhone" inputmode="tel"></div><div class="full"><label>Address</label><input id="storeAddress"></div><div><label>WhatsApp Number</label><input id="storeWhatsapp" inputmode="tel"></div><div><label>Google Maps URL</label><input id="storeMaps" type="url"></div><div class="full"><label>Opening / Closing Hours</label><input id="storeHours"></div></div>
      </section>
      <section class="glass card"><h3>৮. Maintenance Mode</h3><label><input id="maintenanceEnabled" type="checkbox" style="width:auto"> Maintenance Mode চালু</label><label>Maintenance Message</label><textarea id="maintenanceMessage" maxlength="300"></textarea></section>
      <section class="glass card"><h3>৯. App Version & Update</h3>
        <div class="form-grid"><div><label>Version Name</label><input id="appVersionName" placeholder="যেমন 1.2.0"></div><div><label>Version Code</label><input id="appVersionCode" type="number" min="0" step="1"></div><div class="full"><label>APK Download URL</label><input id="appDownloadUrl" type="url" placeholder="https://..."></div></div><label><input id="forceUpdate" type="checkbox" style="width:auto"> Force update required</label>
      </section>
      <section class="glass card"><h3>১০. Telegram Order & Repair Alerts</h3><p class="muted">Cloudflare Worker-এর HTTPS URL দিন। Bot Token ও Chat ID এখানে দেবেন না—সেগুলো Cloudflare-এর Secret হিসেবে থাকবে।</p><label for="telegramWorkerUrl">Cloudflare Worker URL</label><input id="telegramWorkerUrl" type="url" maxlength="2048" placeholder="https://your-worker.your-subdomain.workers.dev"></section>
      <div class="toolbar" style="margin:16px 0"><button id="saveAppControl" class="primary">Save All App Settings</button></div><div id="appControlStatus" class="status" role="status" aria-live="polite"></div>`;
    const set = (id, value) => { const el = $(id); if (el) el.value = value ?? ""; };
    const check = (id, value) => { const el = $(id); if (el) el.checked = Boolean(value); };
    check("noticeEnabled", settings.notice.enabled); set("noticeText", settings.notice.text); set("noticeColor", settings.notice.color || "#f59e0b");
    for (const key of ["bkashEnabled","nagadEnabled","rocketEnabled","codEnabled","bkashNumber","nagadNumber","rocketMerchantNumber","pekuaDelivery","outsideDelivery","minimumOrder"]) {
      const value = settings.checkout[key]; key.endsWith("Enabled") ? check(key, value) : set(key, value);
    }
    set("bkashAccountType", settings.checkout.bkashAccountType || "personal");
    for (const [id,key] of [["storeName","name"],["storeOwnerName","ownerName"],["storeEmail","email"],["storeAddress","address"],["storePhone","phone"],["storeWhatsapp","whatsapp"],["storeMaps","mapsUrl"],["storeHours","openingHours"]]) set(id, settings.store[key]);
    check("maintenanceEnabled", settings.maintenance.enabled); set("maintenanceMessage", settings.maintenance.message);
    set("appVersionName", settings.appUpdate.versionName); set("appVersionCode", settings.appUpdate.versionCode); set("appDownloadUrl", settings.appUpdate.downloadUrl); check("forceUpdate", settings.appUpdate.forceUpdate);
    set("telegramWorkerUrl", settings.notifications?.telegramWorkerUrl || "");
    $("bannerList").innerHTML = settings.banners.map((item, i) => `<div class="glass card"><b>${esc(item.title || "Untitled Banner")}</b> · ${item.active ? "Active" : "Inactive"}<p>${esc(item.subtitle || "")}</p>${item.imageUrl ? '<img class="preview" src="' + esc(item.imageUrl) + '" alt="Banner">' : ""}<div class="toolbar"><button data-banner-edit="${i}">Edit</button><label>Replace image <input type="file" accept="image/*" data-banner-image="${i}" style="max-width:190px"></label><button data-banner-toggle="${i}">${item.active ? "Deactivate" : "Activate"}</button><button class="danger" data-banner-delete="${i}">Delete</button></div></div>`).join("") || '<p class="muted">No banners added.</p>';
    $("categoryList").innerHTML = settings.categories.map((item, i) => `<div class="toolbar card"><input data-category-name="${i}" value="${esc(item.name)}" style="max-width:260px"><span class="muted">${item.active ? "Shown" : "Hidden"}</span><button data-category-save="${i}">Rename</button><button data-category-toggle="${i}">${item.active ? "Hide" : "Show"}</button><button class="danger" data-category-delete="${i}">Delete</button></div>`).join("");
    $("brandList").innerHTML = settings.brands.map((item, i) => `<div class="toolbar card"><input data-brand-name="${i}" value="${esc(item.name)}" maxlength="60" style="max-width:260px"><span class="muted">${item.active ? "Shown" : "Hidden"}</span><button data-brand-save="${i}">Rename</button><button data-brand-toggle="${i}">${item.active ? "Hide" : "Show"}</button><button class="danger" data-brand-delete="${i}">Delete</button></div>`).join("") || '<p class="muted">No brands added.</p>';
    $("couponList").innerHTML = settings.coupons.map((item, i) => `<div class="toolbar card"><b>${esc(item.code)}</b><span>${item.type === "percent" ? item.value + "%" : "৳" + item.value}</span><span>${esc(item.expiry || "No expiry")}</span><span>${item.active ? "Active" : "Inactive"}</span><button data-coupon-edit="${i}">Edit</button><button data-coupon-toggle="${i}">${item.active ? "Deactivate" : "Activate"}</button><button class="danger" data-coupon-delete="${i}">Delete</button></div>`).join("") || '<p class="muted">No coupons added.</p>';
    $("reloadAppControl").onclick = load;
    $("saveAppControl").onclick = async () => {
      settings.notice = { enabled: $("noticeEnabled").checked, text: $("noticeText").value.trim(), color: $("noticeColor").value };
      settings.checkout = { bkashEnabled: $("bkashEnabled").checked, bkashAccountType: $("bkashAccountType").value, bkashNumber: $("bkashNumber").value.trim(), nagadEnabled: $("nagadEnabled").checked, nagadNumber: $("nagadNumber").value.trim(), rocketEnabled: $("rocketEnabled").checked, rocketMerchantNumber: $("rocketMerchantNumber").value.trim(), codEnabled: $("codEnabled").checked, pekuaDelivery: Number($("pekuaDelivery").value || 0), outsideDelivery: Number($("outsideDelivery").value || 0), minimumOrder: Number($("minimumOrder").value || 0) };
      for (const key of ["pekuaDelivery","outsideDelivery","minimumOrder"]) if (!Number.isFinite(settings.checkout[key]) || settings.checkout[key] < 0) return status("Delivery charge ও minimum order শূন্য বা তার বেশি হতে হবে।", true);
      if (settings.checkout.bkashEnabled && !settings.checkout.bkashNumber) return status("bKash চালু রাখতে bKash Number দিন।", true);
      if (settings.checkout.nagadEnabled && !settings.checkout.nagadNumber) return status("Nagad চালু রাখতে Nagad Number দিন।", true);
      if (settings.checkout.rocketEnabled && !settings.checkout.rocketMerchantNumber) return status("Rocket চালু রাখতে Rocket Merchant Number দিন।", true);
      settings.store = { ...settings.store, name: $("storeName").value.trim(), ownerName: $("storeOwnerName").value.trim(), email: $("storeEmail").value.trim(), address: $("storeAddress").value.trim(), phone: $("storePhone").value.trim(), whatsapp: $("storeWhatsapp").value.trim(), mapsUrl: $("storeMaps").value.trim(), openingHours: $("storeHours").value.trim() };
      settings.maintenance = { enabled: $("maintenanceEnabled").checked, message: $("maintenanceMessage").value.trim() || DEFAULTS.maintenance.message };
      const versionCode = Number($("appVersionCode").value || 0);
      if (!Number.isSafeInteger(versionCode) || versionCode < 0) return status("Version Code সঠিক সংখ্যা হতে হবে।", true);
      settings.appUpdate = { versionName: $("appVersionName").value.trim(), versionCode, downloadUrl: $("appDownloadUrl").value.trim(), forceUpdate: $("forceUpdate").checked };
      if (settings.appUpdate.downloadUrl && !/^https:\/\//i.test(settings.appUpdate.downloadUrl)) return status("APK URL অবশ্যই https:// দিয়ে শুরু হতে হবে।", true);
      const workerUrl = $("telegramWorkerUrl").value.trim();
      if (workerUrl) {
        let parsedWorkerUrl;
        try { parsedWorkerUrl = new URL(workerUrl); } catch { return status("Cloudflare Worker URL সঠিক নয়।", true); }
        if (parsedWorkerUrl.protocol !== "https:" || parsedWorkerUrl.username || parsedWorkerUrl.password || parsedWorkerUrl.search || parsedWorkerUrl.hash) return status("Worker URL অবশ্যই নিরাপদ HTTPS URL হতে হবে; query বা credential দেওয়া যাবে না।", true);
      }
      settings.notifications = { ...(settings.notifications || {}), telegramWorkerUrl: workerUrl };
      const error = await save();
      if (error) status("Save হয়নি: " + error + "। Firestore Rules-এ app_config admin read/write অনুমতি প্রয়োজন।", true);
    };
    $("addBanner").onclick = async () => {
      const title = $("bannerTitle").value.trim();
      const file = $("bannerImage").files[0];
      if (!title || !file) return status("Banner title এবং image দুটোই দিন।", true);
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) return status("Image 5 MB-এর কম হতে হবে।", true);
      try {
        status("Image upload হচ্ছে…");
        let imageUrl = "";
        try {
          const form = new FormData(); form.append("file", file); form.append("upload_preset", "msc_unsigned");
          const response = await fetch("https://api.cloudinary.com/v1_1/dxzz341hj/image/upload", { method:"POST", body:form });
          const data = await response.json();
          if (!response.ok || !data.secure_url) throw new Error(data.error?.message || "Cloudinary upload failed");
          imageUrl = data.secure_url;
        } catch (cloudError) {
          if (file.size > 450 * 1024) throw new Error("Cloudinary ব্যর্থ হয়েছে; Base64 fallback-এর জন্য 450 KB-এর কম ছবি দিন। " + cloudError.message);
          imageUrl = await new Promise((resolve,reject) => { const reader=new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file); });
        }
        settings.banners.push({ id: crypto.randomUUID(), title, subtitle: $("bannerSubtitle").value.trim(), buttonText: $("bannerButton").value.trim(), imageUrl, active: true });
        const error = await save(); render(); if (error) status("Firestore save হয়নি: " + error, true);
      } catch (error) { status("Banner যোগ হয়নি: " + error.message, true); }
    };
    $("bannerList").addEventListener("change", async (event) => {
      const input = event.target.closest("[data-banner-image]");
      if (!input || !input.files?.[0]) return;
      const file = input.files[0];
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) return status("Image 5 MB-এর কম হতে হবে।", true);
      try {
        let imageUrl = "";
        try {
          const form = new FormData(); form.append("file", file); form.append("upload_preset", "msc_unsigned");
          const response = await fetch("https://api.cloudinary.com/v1_1/dxzz341hj/image/upload", { method: "POST", body: form });
          const data = await response.json();
          if (!response.ok || !data.secure_url) throw new Error(data.error?.message || "Cloudinary upload failed");
          imageUrl = data.secure_url;
        } catch (error) {
          if (file.size > 450 * 1024) throw new Error("Cloudinary ব্যর্থ; Base64 fallback-এর জন্য 450 KB-এর কম ছবি দিন।");
          imageUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
        }
        settings.banners[Number(input.dataset.bannerImage)].imageUrl = imageUrl;
        const error = await save(); render();
        if (error) status("ছবি পরিবর্তন হয়েছে, কিন্তু Firestore save হয়নি: " + error, true);
      } catch (error) { status("ছবি পরিবর্তন হয়নি: " + error.message, true); }
    });
    $("bannerList").onclick = async (event) => {
      const edit = event.target.closest("[data-banner-edit]"); const toggle = event.target.closest("[data-banner-toggle]"); const del = event.target.closest("[data-banner-delete]");
      if (edit) { const item = settings.banners[Number(edit.dataset.bannerEdit)]; const title = prompt("Banner title", item.title || ""); if (title === null) return; const subtitle = prompt("Subtitle", item.subtitle || ""); if (subtitle === null) return; const buttonText = prompt("Button text", item.buttonText || ""); if (buttonText === null) return; Object.assign(item, { title: title.trim(), subtitle: subtitle.trim(), buttonText: buttonText.trim() }); }
      if (toggle) settings.banners[Number(toggle.dataset.bannerToggle)].active = !settings.banners[Number(toggle.dataset.bannerToggle)].active;
      if (del) settings.banners.splice(Number(del.dataset.bannerDelete),1);
      if (edit || toggle || del) { const error = await save(); render(); if (error) status("Firestore save হয়নি: " + error, true); }
    };
    $("addCategory").onclick = async () => {
      const name = $("newCategory").value.trim();
      if (!name) return status("Category name লিখুন।", true);
      if (settings.categories.some((item) => item.name.toLowerCase() === name.toLowerCase())) return status("এই Category আগে থেকেই আছে।", true);
      settings.categories.push({ name, active: true }); const error = await save(); render(); if (error) status("Firestore save হয়নি: " + error, true);
    };
    $("categoryList").onclick = async (event) => {
      const saveButton = event.target.closest("[data-category-save]"); const toggle = event.target.closest("[data-category-toggle]"); const del = event.target.closest("[data-category-delete]");
      const action = saveButton || toggle || del; if (!action) return; const i = Number(action.dataset.categorySave ?? action.dataset.categoryToggle ?? action.dataset.categoryDelete);
      if (saveButton) { const name = root.querySelector('[data-category-name="' + i + '"]').value.trim(); if (!name) return status("Category name খালি রাখা যাবে না।", true); if (settings.categories.some((item, index) => index !== i && item.name.toLowerCase() === name.toLowerCase())) return status("এই Category আগে থেকেই আছে।", true); settings.categories[i].name = name; }
      if (toggle) settings.categories[i].active = !settings.categories[i].active;
      if (del) settings.categories.splice(i,1);
      if (saveButton || toggle || del) { const error = await save(); render(); if (error) status("Firestore save হয়নি: " + error, true); }
    };
    $("addBrand").onclick = async () => {
      const name = $("newBrand").value.trim();
      if (!name) return status("Brand name লিখুন।", true);
      if (settings.brands.some((item) => item.name.toLowerCase() === name.toLowerCase())) return status("এই Brand আগে থেকেই আছে।", true);
      settings.brands.push({ name, active: true });
      const error = await save(); render();
      if (error) status("Brand save হয়নি: " + error, true);
    };
    $("brandList").onclick = async (event) => {
      const saveButton = event.target.closest("[data-brand-save]");
      const toggle = event.target.closest("[data-brand-toggle]");
      const del = event.target.closest("[data-brand-delete]");
      const action = saveButton || toggle || del;
      if (!action) return;
      const i = Number(action.dataset.brandSave ?? action.dataset.brandToggle ?? action.dataset.brandDelete);
      if (!Number.isInteger(i) || !settings.brands[i]) return;
      if (saveButton) {
        const name = root.querySelector('[data-brand-name="' + i + '"]').value.trim();
        if (!name) return status("Brand name খালি রাখা যাবে না।", true);
        if (settings.brands.some((item, index) => index !== i && item.name.toLowerCase() === name.toLowerCase())) return status("এই Brand আগে থেকেই আছে।", true);
        settings.brands[i].name = name;
      }
      if (toggle) settings.brands[i].active = !settings.brands[i].active;
      if (del) {
        if (!confirm("এই Brand মুছে ফেলবেন?")) return;
        settings.brands.splice(i, 1);
      }
      const error = await save(); render();
      if (error) status("Brand save হয়নি: " + error, true);
    };
    $("addCoupon").onclick = async () => {
      const code = $("couponCode").value.trim().toUpperCase(); const value = Number($("couponValue").value); const type = $("couponType").value; const expiry = $("couponExpiry").value;
      if (!/^[A-Z0-9_-]{3,30}$/.test(code) || !Number.isFinite(value) || value <= 0) return status("Coupon code (৩-৩০ অক্ষর) ও সঠিক discount value দিন।", true);
      if (type === "percent" && value > 100) return status("Percentage discount 100%-এর বেশি হতে পারবে না।", true);
      if (expiry && expiry < new Date().toISOString().slice(0, 10)) return status("Coupon expiry date অতীতের হতে পারবে না।", true);
      if (settings.coupons.some((item) => item.code === code)) return status("এই Coupon Code আগে থেকেই আছে।", true);
      settings.coupons.push({ code, type, value, expiry, active: true }); const error = await save(); render(); if (error) status("Firestore save হয়নি: " + error, true);
    };
    $("couponList").onclick = async (event) => {
      const edit = event.target.closest("[data-coupon-edit]");
      const toggle = event.target.closest("[data-coupon-toggle]");
      const del = event.target.closest("[data-coupon-delete]");
      const action = edit || toggle || del;
      if (!action) return;
      const i = Number(action.dataset.couponEdit ?? action.dataset.couponToggle ?? action.dataset.couponDelete);
      const coupon = settings.coupons[i];
      if (!coupon) return;
      if (edit) {
        const value = prompt("Discount value", String(coupon.value));
        if (value === null) return;
        const nextValue = Number(value);
        if (!Number.isFinite(nextValue) || nextValue <= 0 || (coupon.type === "percent" && nextValue > 100)) return status("Discount value সঠিক নয়।", true);
        const expiry = prompt("Expiry date (YYYY-MM-DD, blank for no expiry)", coupon.expiry || "");
        if (expiry === null) return;
        if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return status("Expiry date YYYY-MM-DD ফরম্যাটে দিন।", true);
        coupon.value = nextValue;
        coupon.expiry = expiry;
      }
      if (toggle) coupon.active = !coupon.active;
      if (del) {
        if (!confirm("এই Coupon মুছে ফেলবেন?")) return;
        settings.coupons.splice(i, 1);
      }
      const error = await save(); render();
      if (error) status("Coupon save হয়নি: " + error, true);
    };
  }
  load();
}
