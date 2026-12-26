import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { collection, collectionGroup, doc, getDoc, getDocs, getFirestore, runTransaction, serverTimestamp, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const configResponse = await fetch("./firebase-config.json", { cache: "no-store" });
if (!configResponse.ok) throw new Error("Firebase configuration could not be loaded.");
const shared = await configResponse.json();
const app = getApps().length ? getApp() : initializeApp(shared.firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, shared.firestoreDatabaseId);
let adminReady = false;
let activeLoad = 0;
let posCart = [];
let posProducts = [];
let revenueOrders = [];
let revenuePosSales = [];
let revenueProducts = [];
let revenueUnsubs = [];
let revenueObserver = null;
let revenueLoading = false;
let revenueRefreshQueued = false;
const ADMIN_READ_PAGE_SIZE = 100;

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
  "Shop": "shopChannel",
  "Point of Sale": "pointOfSale"
};
async function readCollection(name, group = false) {
  try {
    const source = group ? collectionGroup(db, name) : collection(db, name);
    const pageQuery = ["orders", "posSales"].includes(name)
      ? query(source, orderBy("createdAt", "desc"), limit(ADMIN_READ_PAGE_SIZE))
      : query(source, limit(ADMIN_READ_PAGE_SIZE));
    const snapshot = await getDocs(pageQuery);
    return { rows: snapshot.docs.map((item) => ({ id: item.id, path: item.ref.path, ...item.data() })), error: "", limited: snapshot.size === ADMIN_READ_PAGE_SIZE };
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
  const limited = Object.entries(results).filter(([, result]) => result.limited).map(([label]) => label);
  if (limited.length) root.append(node("p", "Read সীমিত রাখতে প্রতিটি তালিকায় সর্বোচ্চ " + ADMIN_READ_PAGE_SIZE + "টি রেকর্ড দেখানো হচ্ছে। আরও পুরোনো রেকর্ড এই সংক্ষিপ্ত ভিউতে অন্তর্ভুক্ত নয়: " + limited.join(", ") + "।", "notice"));
}


function updateProductRevenue() {
  const target=$("totalRevenue");
  if(!target||!adminReady)return;
  const recognized=revenueOrders.filter((item)=>{
    const status=String(item.status||item.trackingStatus||"");
    return status!=="Cancelled"&&(item.paymentStatus==="Verified"||(item.paymentMethod==="Cash on Delivery"&&status==="Delivered"));
  }).reduce((sum,item)=>sum+(Number(item.total)||0),0);
  const pos=revenuePosSales.reduce((sum,item)=>sum+(Number(item.total)||0),0);
  const formatted="৳"+(recognized+pos).toLocaleString("en-BD",{maximumFractionDigits:2});
  if(target.textContent!==formatted)target.textContent=formatted;
}
function publishDashboardSnapshot(limited = false) {
  const snapshot = {
    orders: revenueOrders,
    posSales: revenuePosSales,
    products: revenueProducts,
    limited,
    fetchedAt: new Date(),
  };
  window.__MSC_DASHBOARD_SNAPSHOT__ = snapshot;
  window.dispatchEvent(new CustomEvent("msc:dashboard-snapshot", { detail: snapshot }));
}

function stopProductRevenueSync() {
  revenueLoadVersion++;
  revenueLoading = false;
  revenueRefreshQueued = false;
  revenueUnsubs.forEach((unsubscribe)=>unsubscribe());
  revenueUnsubs=[];
  if(revenueObserver){revenueObserver.disconnect();revenueObserver=null;}
  revenueOrders = [];
  revenuePosSales = [];
  revenueProducts = [];
  window.__MSC_DASHBOARD_SNAPSHOT__ = null;
  window.dispatchEvent(new CustomEvent("msc:dashboard-snapshot", { detail: null }));
}
let revenueLoadVersion = 0;
async function startProductRevenueSync() {
  const target = $("totalRevenue");
  if (!target || !adminReady) return;
  if (revenueLoading) {
    revenueRefreshQueued = true;
    return;
  }
  const version = ++revenueLoadVersion;
  revenueLoading = true;
  try {
    // One bounded snapshot is shared by the revenue total, sales chart and low-stock panel.
    const [ordersSnapshot, posSnapshot, productsSnapshot] = await Promise.all([
      getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(ADMIN_READ_PAGE_SIZE))),
      getDocs(query(collection(db, "posSales"), orderBy("createdAt", "desc"), limit(ADMIN_READ_PAGE_SIZE))),
      getDocs(query(collection(db, "products"), limit(ADMIN_READ_PAGE_SIZE)))
    ]);
    if (version !== revenueLoadVersion || !auth.currentUser) return;
    revenueOrders = ordersSnapshot.docs.map((item) => item.data());
    revenuePosSales = posSnapshot.docs.map((item) => item.data());
    revenueProducts = productsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    updateProductRevenue();
    const limited = ordersSnapshot.size === ADMIN_READ_PAGE_SIZE || posSnapshot.size === ADMIN_READ_PAGE_SIZE || productsSnapshot.size === ADMIN_READ_PAGE_SIZE;
    if (limited) target.title = "Orders, POS Sales ও Products থেকে সর্বোচ্চ ১০০টি করে রেকর্ড; সম্পূর্ণ ঐতিহাসিক মোট নয়।";
    publishDashboardSnapshot(limited);
  } catch (error) {
    console.error("Bounded shared dashboard snapshot failed:", error);
  } finally {
    if (version === revenueLoadVersion) {
      revenueLoading = false;
      if (revenueRefreshQueued) {
        revenueRefreshQueued = false;
        void startProductRevenueSync();
      }
    }
  }
}
window.addEventListener("msc:admin-refresh", () => {
  if (adminReady) startProductRevenueSync();
});

function renderPosCart(root) {
  const cart = node("div", undefined, "glass card");
  cart.append(node("h3", "বিক্রয় তালিকা"));
  const list = node("div", undefined, "table-wrap");
  const tableEl = node("table");
  const head = node("tr");
  ["পণ্য", "পরিমাণ", "একক মূল্য", "মোট", "অ্যাকশন"].forEach((label) => head.append(node("th", label)));
  const thead = node("thead"); thead.append(head);
  const tbody = node("tbody");
  posCart.forEach((item, index) => {
    const row = node("tr");
    [item.name, String(item.quantity), money(item.price), money(item.price * item.quantity)].forEach((value) => row.append(node("td", value)));
    const actionCell = node("td");
    const remove = node("button", "বাদ দিন"); remove.type = "button";
    remove.addEventListener("click", () => { posCart.splice(index, 1); renderPage("pointOfSale"); });
    actionCell.append(remove); row.append(actionCell); tbody.append(row);
  });
  if (!posCart.length) { const row=node("tr"),cell=node("td","এখনো কোনো পণ্য যোগ করা হয়নি।");cell.colSpan=5;row.append(cell);tbody.append(row); }
  tableEl.append(thead,tbody);list.append(tableEl);cart.append(list);
  const total = posCart.reduce((sum,item)=>sum+item.price*item.quantity,0);
  cart.append(node("p","সর্বমোট: "+money(total),"pos-total"));
  const fields = node("div", undefined, "pos-checkout-fields");
  const customer = node("input"); customer.id="posCustomerName";customer.placeholder="কাস্টমারের নাম (ঐচ্ছিক)";
  const phone = node("input"); phone.id="posCustomerPhone";phone.placeholder="ফোন নম্বর (ঐচ্ছিক)";phone.inputMode="tel";
  const method = node("select");method.id="posPaymentMethod";
  [["Cash","নগদ"],["bKash","bKash"],["Nagad","Nagad"],["Rocket","Rocket"]].forEach(([value,label])=>{const option=node("option",label);option.value=value;method.append(option);});
  const txn = node("input");txn.id="posTransactionId";txn.placeholder="Wallet Transaction ID (প্রযোজ্য হলে)";
  const save = node("button","বিক্রয় সম্পন্ন করুন");save.id="posCompleteSale";save.type="button";save.disabled=!posCart.length;
  save.addEventListener("click", async()=>{
    const paymentMethod=method.value, transactionId=txn.value.trim();
    if(!posCart.length){alert("বিক্রয়ের জন্য পণ্য যোগ করুন।");return;}
    if(paymentMethod!=="Cash"&&!transactionId){alert("Wallet পেমেন্টের Transaction ID দিন।");return;}
    save.disabled=true;save.textContent="সংরক্ষণ হচ্ছে…";
    try{
      const user=auth.currentUser;
      if(!user)throw new Error("Admin session পাওয়া যায়নি।");
      const saleRef=doc(collection(db,"posSales"));
      const cartSnapshot=posCart.map(item=>({...item}));
      await runTransaction(db,async(transaction)=>{
        const productRefs=cartSnapshot.map(item=>doc(db,"products",item.productId));
        const snapshots=[];
        for(const productRef of productRefs)snapshots.push(await transaction.get(productRef));
        const items=[];
        let totalAmount=0;
        snapshots.forEach((snapshot,index)=>{
          const cartItem=cartSnapshot[index];
          if(!snapshot.exists())throw new Error("পণ্য পাওয়া যায়নি: "+cartItem.name);
          const product=snapshot.data();
          const stock=Number(product.stockQuantity ?? product.stock ?? 0);
          const currentPrice=Number(product.price);
          if(!Number.isFinite(currentPrice)||currentPrice<=0)throw new Error("পণ্যের বিক্রয়মূল্য সঠিক নয়: "+cartItem.name);
          if(currentPrice!==cartItem.price)throw new Error("পণ্যের দাম পরিবর্তিত হয়েছে। POS রিফ্রেশ করে পণ্যটি আবার যোগ করুন: "+cartItem.name);
          if(!Number.isSafeInteger(stock)||stock<cartItem.quantity)throw new Error("পর্যাপ্ত স্টক নেই: "+cartItem.name+" (বর্তমান স্টক "+stock+")");
          if(product.productStatus==="draft"||product.productStatus==="archived"||product.inStock===false)throw new Error("এই পণ্যটি বিক্রির জন্য সক্রিয় নয়: "+cartItem.name);
          const nextStock=stock-cartItem.quantity;
          transaction.update(productRefs[index],{stockQuantity:nextStock,stock:nextStock,inStock:nextStock>0,updatedAt:serverTimestamp()});
          const lineTotal=currentPrice*cartItem.quantity;
          totalAmount+=lineTotal;
          items.push({productId:cartItem.productId,name:product.name||cartItem.name,category:product.category||"",quantity:cartItem.quantity,unitPrice:currentPrice,lineTotal});
        });
        transaction.set(saleRef,{
          saleId:saleRef.id,source:"admin_pos",items,subtotal:totalAmount,total:totalAmount,
          customerName:customer.value.trim(),customerPhone:phone.value.trim(),
          paymentMethod,paymentStatus:"Paid",transactionId:paymentMethod==="Cash"?"":transactionId,
          status:"Completed",createdBy:user.uid,createdAt:serverTimestamp()
        });
      });
      // Reflect the committed POS sale in the shared dashboard snapshot without another Firestore read.
      const saleTotal = cartSnapshot.reduce((sum, item) => sum + item.price * item.quantity, 0);
      revenuePosSales = [{ total: saleTotal, status: "Completed", createdAt: new Date() }, ...revenuePosSales].slice(0, ADMIN_READ_PAGE_SIZE);
      if (revenueLoading) revenueRefreshQueued = true;
      const soldByProduct = new Map();
      cartSnapshot.forEach((item) => soldByProduct.set(String(item.productId), (soldByProduct.get(String(item.productId)) || 0) + Number(item.quantity || 0)));
      revenueProducts = revenueProducts.map((product) => {
        const sold = soldByProduct.get(String(product.id)) || 0;
        if (!sold) return product;
        const stock = Math.max(0, Number(product.stockQuantity ?? product.stock ?? 0) - sold);
        return { ...product, stockQuantity: stock, stock };
      });
      updateProductRevenue();
      publishDashboardSnapshot(revenueOrders.length >= ADMIN_READ_PAGE_SIZE || revenuePosSales.length >= ADMIN_READ_PAGE_SIZE || revenueProducts.length >= ADMIN_READ_PAGE_SIZE);
      posCart=[];alert("বিক্রয় সংরক্ষিত হয়েছে। Sale ID: "+saleRef.id);renderPage("pointOfSale");
    }catch(error){alert("বিক্রয় সংরক্ষণ হয়নি: "+(error.message||error));save.disabled=false;save.textContent="বিক্রয় সম্পন্ন করুন";}
  });
  fields.append(customer,phone,method,txn,save);cart.append(fields);root.append(cart);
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
    const [orders, repairs, posSales] = await Promise.all([readCollection("orders"), readCollection("repairOrders", true), readCollection("posSales")]);
    const recognizedOrders = orders.rows.filter((item) => { const status=String(item.status || item.trackingStatus || ""); return status !== "Cancelled" && (item.paymentStatus === "Verified" || (item.paymentMethod === "Cash on Delivery" && status === "Delivered")); });
    const orderRevenue = recognizedOrders.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const posRevenue = posSales.rows.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const pending = orders.rows.filter((item) => item.paymentStatus === "Pending verification").reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const rows = [...orders.rows.map((item) => [item.orderId || item.id, item.customerName || item.name, item.paymentMethod, item.paymentStatus || item.status, money(item.total), dateText(item.createdAt)]), ...posSales.rows.map((item) => [item.saleId || item.id, item.customerName || "Walk-in", item.paymentMethod, item.paymentStatus || item.status, money(item.total), dateText(item.createdAt)])];
    const content = [statCards([["নিশ্চিত অনলাইন বিক্রয়", money(orderRevenue)], ["POS বিক্রয়", money(posRevenue)], ["যাচাই অপেক্ষমাণ", money(pending)], ["মোট অর্ডার", String(orders.rows.length + posSales.rows.length)]]), table(["অর্ডার / Sale ID", "কাস্টমার", "পেমেন্ট", "অবস্থা", "পরিমাণ", "তারিখ"], rows)];
    finish("আর্থিক হিসাব", "Read সীমিত রাখতে Orders, POS Sales ও Repair bookings থেকে সর্বোচ্চ ১০০টি করে রেকর্ড নিয়ে হিসাব করা হয়েছে। সম্পূর্ণ ঐতিহাসিক মোট নয়। COD কেবল Delivered হলে বিক্রয় হিসেবে গণনা করা হয়।", content);
    appendErrors(root, { "Orders": orders, "Repair bookings": repairs, "POS Sales": posSales });
    return;
  }
  if (pageId === "analytics") {
    const names = [["Products", "products"], ["Orders", "orders"], ["Customers", "users"], ["Repairs", "repairOrders"], ["Reviews", "reviews"], ["Questions", "questions"], ["POS Sales", "posSales"]];
    const results = await Promise.all(names.map(async ([label, name]) => [label, await readCollection(name, ["repairOrders", "reviews", "questions"].includes(name))]));
    const lookup = Object.fromEntries(results);
    const verifiedRevenue = (lookup.Orders?.rows || []).filter((item) => { const status=String(item.status || item.trackingStatus || ""); return status !== "Cancelled" && (item.paymentStatus === "Verified" || (item.paymentMethod === "Cash on Delivery" && status === "Delivered")); }).reduce((sum, item) => sum + (Number(item.total) || 0), 0) + (lookup["POS Sales"]?.rows || []).reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const cards = names.map(([label]) => [label, String(lookup[label]?.rows.length ?? "—")]);
    cards.push(["নিশ্চিত বিক্রয়", money(verifiedRevenue)]);
    const content = [statCards(cards), node("p", "এই পরিসংখ্যান সরাসরি Firestore collection থেকে গণনা করা। কোনো historical snapshot না থাকায় আগের সময়ের তুলনামূলক শতাংশ দেখানো হচ্ছে না।", "notice")];
    finish("Analytics", "প্রতিটি Collection থেকে সর্বোচ্চ ১০০টি রেকর্ড নিয়ে হিসাব; এটি সম্পূর্ণ ঐতিহাসিক মোট নয়।", content);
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
    const [products, sales] = await Promise.all([readCollection("products"), readCollection("posSales")]);
    posProducts = products.rows.filter((item) => item.productStatus !== "draft" && item.productStatus !== "archived" && item.inStock !== false && Number.isFinite(Number(item.price)) && Number(item.price) > 0 && Number(item.stockQuantity ?? item.stock ?? 0) > 0);
    const selector = node("select"); selector.id="posProductSelect";
    const placeholder=node("option","পণ্য নির্বাচন করুন");placeholder.value="";selector.append(placeholder);
    posProducts.forEach((item)=>{const option=node("option",(item.name||item.id)+" · "+money(item.price)+" · স্টক "+Number(item.stockQuantity??item.stock??0));option.value=item.id;selector.append(option);});
    const quantity=node("input");quantity.id="posQuantity";quantity.type="number";quantity.min="1";quantity.step="1";quantity.value="1";quantity.placeholder="পরিমাণ";
    const add=node("button","তালিকায় যোগ করুন");add.type="button";add.disabled=!posProducts.length;
    add.addEventListener("click",()=>{
      const product=posProducts.find(item=>String(item.id)===selector.value);
      const qty=Number(quantity.value);
      if(!product||!Number.isSafeInteger(qty)||qty<1){alert("সঠিক পণ্য ও পরিমাণ নির্বাচন করুন।");return;}
      const stock=Number(product.stockQuantity??product.stock??0);
      const existing=posCart.find(item=>item.productId===String(product.id));
      if(qty+(existing?.quantity||0)>stock){alert("পর্যাপ্ত স্টক নেই।");return;}
      if(existing)existing.quantity+=qty;else posCart.push({productId:String(product.id),name:product.name||String(product.id),price:Number(product.price),quantity:qty});
      renderPage("pointOfSale");
    });
    const picker=node("div",undefined,"pos-product-picker");picker.append(selector,quantity,add);
    const rows=sales.rows.map((item)=>[item.saleId||item.id,item.customerName||"Walk-in",money(item.total),item.paymentMethod,item.status,dateText(item.createdAt)]);
    const content=[node("p","এখানে সম্পন্ন বিক্রয় Firestore-এর posSales-এ সংরক্ষিত হয় এবং পণ্যের স্টক একই transaction-এ কমানো হয়।","notice"),picker];
    finish("Point of Sale","Read সীমিত রাখতে সর্বোচ্চ ১০০টি পণ্য ও ১০০টি বিক্রয় রেকর্ড পড়া হয়।",content);
    renderPosCart(root);
    root.append(table(["Sale ID","কাস্টমার","মোট","পেমেন্ট","অবস্থা","তারিখ"],rows));
    appendErrors(root,{"Products":products,"POS Sales":sales});
    return;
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
    stopProductRevenueSync();
    adminReady=false;
    return;
  }
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims?.admin !== true) throw new Error("Admin custom claim is required.");
    adminReady = true;
    startProductRevenueSync();
  } catch (error) {
    activeLoad++;
    stopProductRevenueSync();
    adminReady=false;
    console.error("Admin data module access denied:", error);
  }
});
