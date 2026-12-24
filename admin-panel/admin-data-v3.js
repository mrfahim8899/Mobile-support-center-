import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { collection, collectionGroup, doc, getDoc, getDocs, getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const configResponse = await fetch("./firebase-config.json", { cache: "no-store" });
if (!configResponse.ok) throw new Error("Firebase configuration could not be loaded.");
const shared = await configResponse.json();
const app = getApps().length ? getApp() : initializeApp(shared.firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, shared.firestoreDatabaseId);
let adminReady = false;
let activeLoad = 0;

const money = (value) => "৳" + (Number.isFinite(Number(value)) ? Number(value).toLocaleString("en-BD", { maximumFractionDigits: 2 }) : "0");
const dateText = (value) => {
  if (!value) return "—";
  const date = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("bn-BD");
};
const text = (value) => value === null || value === undefined || value === "" ? "—" : String(value);
function node(tag, value, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
}
function table(headers, rows) {
  const wrap = node("div", undefined, "table-wrap");
  const tableEl = node("table");
  const thead = node("thead");
  const headRow = node("tr");
  headers.forEach((header) => headRow.append(node("th", header)));
  thead.append(headRow);
  const tbody = node("tbody");
  if (!rows.length) {
    const tr = node("tr");
    const td = node("td", "এই বিভাগে Firestore-এ কোনো রেকর্ড পাওয়া যায়নি।", "order-empty");
    td.colSpan = headers.length;
    tr.append(td);
    tbody.append(tr);
  } else {
    rows.forEach((values) => {
      const tr = node("tr");
      values.forEach((value) => tr.append(node("td", text(value))));
      tbody.append(tr);
    });
  }
  tableEl.append(thead, tbody);
  wrap.append(tableEl);
  return wrap;
}
function statCards(items) {
  const grid = node("div", undefined, "stats");
  items.forEach(([label, value]) => {
    const card = node("article", undefined, "glass stat");
    card.append(node("span", label, "muted"), node("strong", value));
    grid.append(card);
  });
  return grid;
}
function sectionHeading(title, description) {
  const head = node("div", undefined, "section-head");
  const copy = node("div");
  copy.append(node("h2", title), node("p", description, "muted"));
  const refresh = node("button", "ডেটা রিফ্রেশ");
  refresh.type = "button";
  refresh.addEventListener("click", () => renderPage(titleToPage[title]));
  head.append(copy, refresh);
  return head;
}
const titleToPage = {
  "আর্থিক হিসাব": "finances",
  "Analytics": "analytics",
  "Marketing": "marketing",
  "Discounts": "discounts",
  "Online Store": "onlineStore",
  "Point of Sale": "pointOfSale",
  "Shop": "shopChannel"
};
async function readCollection(name, group = false) {
  try {
    const snapshot = await getDocs(group ? collectionGroup(db, name) : collection(db, name));
    return { rows: snapshot.docs.map((item) => ({ id: item.id, path: item.ref.path, ...item.data() })), error: "" };
  } catch (error) {
    return { rows: [], error: error?.message || "Firestore read failed" };
  }
}
async function readStoreSettings() {
  try {
    const snapshot = await getDoc(doc(db, "app_config", "store_settings"));
    return { data: snapshot.exists() ? snapshot.data() : null, exists: snapshot.exists(), error: "" };
  } catch (error) {
    return { data: null, exists: false, error: error?.message || "Settings read failed" };
  }
}
function appendErrors(root, results) {
  const errors = Object.entries(results).filter(([, result]) => result.error);
  errors.forEach(([label, result]) => root.append(node("p", label + ": " + result.error, "notice")));
}
function settingsButton() {
  const button = node("button", "Store Settings খুলুন");
  button.type = "button";
  button.addEventListener("click", () => {
    document.querySelector('#nav [data-page="appControl"]')?.click();
  });
  return button;
}
async function renderPage(pageId) {
  if (!adminReady || !pageId) return;
  const requestId = ++activeLoad;
  const root = $(pageId + "Page");
  if (!root) return;
  root.replaceChildren(node("p", "Firestore থেকে আসল ডেটা লোড হচ্ছে…", "muted"));
  const finish = (title, description, content) => {
    if (requestId !== activeLoad || !adminReady) return;
    root.replaceChildren(sectionHeading(title, description), ...content);
  };

  if (pageId === "finances") {
    const [orders, repairs] = await Promise.all([readCollection("orders"), readCollection("repairOrders", true)]);
    const verified = orders.rows.filter((item) => ["Verified", "Delivered"].includes(String(item.status || "")));
    const total = verified.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const pending = orders.rows.filter((item) => item.paymentStatus === "Pending verification").reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const rows = orders.rows.map((item) => [item.orderId || item.id, item.customerName || item.name, item.paymentMethod, item.paymentStatus || item.status, money(item.total), dateText(item.createdAt)]);
    const content = [statCards([["নিশ্চিত বিক্রয়", money(total)], ["যাচাই অপেক্ষমাণ", money(pending)], ["মোট অর্ডার", String(orders.rows.length)], ["রিপেয়ার বুকিং", String(repairs.rows.length)]]), table(["অর্ডার", "কাস্টমার", "পেমেন্ট", "অবস্থা", "পরিমাণ", "তারিখ"], rows)];
    finish("আর্থিক হিসাব", "Orders ও Repair বুকিংয়ের Firestore রেকর্ড থেকে হিসাব করা হয়েছে; কোনো নমুনা ডেটা যোগ করা হয়নি।", content);
    appendErrors(root, { "Orders": orders, "Repair bookings": repairs });
    return;
  }
  if (pageId === "analytics") {
    const names = [["Products", "products"], ["Orders", "orders"], ["Customers", "users"], ["Repairs", "repairOrders"], ["Reviews", "reviews"], ["Questions", "questions"]];
    const results = await Promise.all(names.map(async ([label, name]) => [label, await readCollection(name, ["repairOrders", "reviews", "questions"].includes(name))]));
    const lookup = Object.fromEntries(results);
    const verifiedRevenue = (lookup.Orders?.rows || []).filter((item) => ["Verified", "Delivered"].includes(String(item.status || ""))).reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const cards = names.map(([label]) => [label, String(lookup[label]?.rows.length ?? "—")]);
    cards.push(["নিশ্চিত বিক্রয়", money(verifiedRevenue)]);
    const content = [statCards(cards), node("p", "এই পরিসংখ্যান সরাসরি Firestore collection থেকে গণনা করা। কোনো historical snapshot না থাকায় আগের সময়ের তুলনামূলক শতাংশ দেখানো হচ্ছে না।", "notice")];
    finish("Analytics", "লাইভ ডেটা-ভিত্তিক পরিসংখ্যান; অনুমান বা ডেমো সংখ্যা নয়।", content);
    appendErrors(root, Object.fromEntries(results.map(([label, result]) => [label, result])));
    return;
  }
  const settings = await readStoreSettings();
  if (settings.error) {
    const title = pageId === "onlineStore" ? "Online Store" : pageId === "shopChannel" ? "Shop" : pageId === "discounts" ? "Discounts" : "Marketing";
    finish(title, "Firestore settings পড়া যায়নি।", [node("p", settings.error, "notice")]);
    return;
  }
  const missingSettingsNotice = !settings.exists ? node("p", "app_config/store_settings ডকুমেন্টটি এখনো Firestore-এ নেই।", "notice") : null;
  if (pageId === "marketing") {
    const data = settings.data || {};
    const banners = Array.isArray(data.banners) ? data.banners : [];
    const rows = banners.map((item, index) => [String(index + 1), item.title, item.subtitle, item.active === false ? "বন্ধ" : "চালু", item.imageUrl ? "ছবি সংযুক্ত" : "ছবি নেই"]);
    const content = [missingSettingsNotice, node("p", data.notice?.enabled ? "সক্রিয় নোটিশ: " + text(data.notice.text) : "Firestore-এ কোনো সক্রিয় নোটিশ নেই।", "card"), table(["ক্রম", "Banner", "বিবরণ", "অবস্থা", "ছবি"], rows), settingsButton()].filter(Boolean);
    finish("Marketing", "app_config/store_settings-এর Banner ও Notice ডেটা দেখানো হচ্ছে। সম্পাদনা Store Settings থেকে হবে।", content);
  } else if (pageId === "discounts") {
    const coupons = Array.isArray(settings.data?.coupons) ? settings.data.coupons : [];
    const rows = coupons.map((item) => [item.code, item.type === "percent" ? String(item.value) + "%" : money(item.value), item.expiry || "মেয়াদ নির্ধারিত নয়", item.active === false ? "বন্ধ" : "চালু"]);
    finish("Discounts", "Firestore-এর app_config/store_settings.coupons থেকে কুপন দেখানো হচ্ছে।", [missingSettingsNotice, table(["কুপন কোড", "ছাড়", "মেয়াদ", "অবস্থা"], rows), settingsButton()].filter(Boolean));
  } else if (pageId === "onlineStore" || pageId === "shopChannel") {
    const store = settings.data?.store || {};
    const rows = Object.entries(store).map(([key, value]) => [key, typeof value === "object" ? JSON.stringify(value) : value]);
    finish(pageId === "onlineStore" ? "Online Store" : "Shop", "Firestore-এর সংরক্ষিত Store configuration; কোনো কাল্পনিক channel status দেখানো হচ্ছে না।", [missingSettingsNotice, table(["সেটিং", "সংরক্ষিত মান"], rows), settingsButton()].filter(Boolean));
  } else if (pageId === "pointOfSale") {
    const orders = await readCollection("orders");
    const rows = orders.rows.map((item) => [item.orderId || item.id, item.customerName || item.name, money(item.total), item.paymentMethod, item.status || item.paymentStatus, dateText(item.createdAt)]);
    finish("Point of Sale", "বর্তমানে Firestore-এ থাকা অর্ডার রেকর্ড দেখানো হচ্ছে। আলাদা POS sale collection বা checkout flow এই রিপোজিটরিতে পাওয়া যায়নি; তাই নতুন POS বিক্রয় তৈরি করার ভান করা হচ্ছে না।", [table(["অর্ডার", "কাস্টমার", "মোট", "পেমেন্ট", "অবস্থা", "তারিখ"], rows)]);
    appendErrors(root, { "Orders": orders });
    return;
  }
  if (settings.error) {
    if (requestId === activeLoad) root.replaceChildren(sectionHeading(pageId === "onlineStore" ? "Online Store" : pageId === "shopChannel" ? "Shop" : pageId === "discounts" ? "Discounts" : "Marketing", "Firestore settings পড়া যায়নি।", []), node("p", settings.error, "notice"));
  } else if (!settings.exists) {
    root.append(node("p", "app_config/store_settings ডকুমেন্টটি এখনো Firestore-এ নেই।", "notice"), settingsButton());
  }
}
document.addEventListener("click", (event) => {
  const button = event.target.closest('#nav [data-page], #mobileBottomNav [data-page]');
  if (!button) return;
  const pageId = button.dataset.page;
  if (["finances", "analytics", "marketing", "discounts", "onlineStore", "pointOfSale", "shopChannel"].includes(pageId)) {
    window.setTimeout(() => renderPage(pageId), 0);
  }
});
onAuthStateChanged(auth, async (user) => {
  adminReady = false;
  if (!user) {
    activeLoad++;
    return;
  }
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims?.admin !== true) throw new Error("Admin custom claim is required.");
    adminReady = true;
  } catch (error) {
    activeLoad++;
    console.error("Admin data module access denied:", error);
  }
});
