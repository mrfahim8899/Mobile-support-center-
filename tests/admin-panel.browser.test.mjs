import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mime = { ".html":"text/html", ".js":"text/javascript", ".json":"application/json", ".css":"text/css", ".png":"image/png" };
const server = http.createServer((req,res)=>{
  const pathname = decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  const target = path.resolve(root, "." + pathname);
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.writeHead(404); res.end("Not found"); return;
  }
  res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream"});
  fs.createReadStream(target).pipe(res);
});
await new Promise(resolve=>server.listen(4173,"127.0.0.1",resolve));

const contactAdminHtml = fs.readFileSync(path.join(root, "admin-panel/index.html"), "utf8");
const contactAdminJs = fs.readFileSync(path.join(root, "admin-panel/app.js"), "utf8");
assert.match(contactAdminHtml, /id="contactMessagesPage"/);
assert.match(contactAdminHtml, /id="contactMessagesTable"/);
assert.match(contactAdminHtml, /data-page="contactMessages"/);
assert.match(contactAdminJs, /watch\("contactMessages"/);
assert.match(contactAdminJs, /data-contact-read/);
assert.match(contactAdminJs, /data-contact-delete/);


const appModule = [
  "let app=null;",
  "export function getApps(){return app?[app]:[]}",
  "export function getApp(){return app}",
  "export function initializeApp(config){app={options:config};return app}"
].join("\n");
const authModule = [
  "const auth={};",
  "export function getAuth(){return auth}",
  "export function onAuthStateChanged(auth,callback){",
  " const admin=new URLSearchParams(location.search).get('admin')!=='0';",
  " const user=admin?{uid:'test-admin',getIdTokenResult:async()=>({claims:{admin:true}})}:{uid:'ordinary-user',getIdTokenResult:async()=>({claims:{}})};",
  " auth.currentUser=user;",
  " queueMicrotask(()=>callback(user));",
  " return ()=>{};",
  "}"
].join("\n");
const firestoreModule = [
  "const state={",
  " products:[{id:'101',data:{id:101,name:'Test Charger',category:'Charging',price:100,stockQuantity:5,stock:5,inStock:true,productStatus:'published'}}],",
  " orders:[{id:'order-1',data:{orderId:'order-1',customerName:'Test Buyer',paymentMethod:'bKash',paymentStatus:'Verified',total:200,status:'Verified',createdAt:new Date('2026-01-01T00:00:00Z')}}],",
  " users:[{id:'user-1',data:{name:'Test Customer',email:'test@example.com'}}],",
  " repairOrders:[{id:'repair-1',data:{status:'Pending'}}],",
  " reviews:[{id:'review-1',data:{message:'Good'}}],",
  " questions:[{id:'question-1',data:{message:'Compatible?'}}],",
  " posSales:[]",
  "};",
  "const settings={banners:[{title:'Test Banner',subtitle:'Banner description',active:true,imageUrl:'https://example.com/banner.jpg'}],notice:{enabled:true,text:'Test notice'},coupons:[{code:'TEST10',type:'percent',value:10,active:true}],store:{name:'Mobile Service Center',phone:'01700000000'}};",
  "globalThis.__firestoreTestState=state;",
  "const watchers={};",
  "function makeSnapshot(name){return {docs:(state[name]||[]).map(item=>({id:item.id,ref:{path:name+'/'+item.id},data:()=>item.data}))};}",
  "function notify(name){(watchers[name]||[]).forEach(callback=>callback(makeSnapshot(name)));}",
  "export function getFirestore(){return state}",
  "export function collection(db,name){return {kind:'collection',name}}",
  "export function collectionGroup(db,name){return {kind:'group',name}}",
  "export function query(ref,...constraints){return {...ref,constraints}}",
  "export function orderBy(field,direction){return {type:'orderBy',field,direction}}",
  "export function limit(count){return {type:'limit',count}}",
  "export function doc(db,...args){",
  " if(args.length===0&&db?.kind==='collection')return {path:db.name+'/sale-test-1',id:'sale-test-1'};",
  " if(args.length===1&&args[0]?.kind==='collection')return {path:args[0].name+'/sale-test-1',id:'sale-test-1'};",
  " return {path:args.join('/'),id:args.at(-1)};",
  "}",
  "export async function getDoc(ref){",
  " if(ref.path==='app_config/store_settings')return {exists:()=>true,data:()=>settings};",
  " const [name,id]=ref.path.split('/');",
  " const item=(state[name]||[]).find(x=>x.id===id);",
  " return {exists:()=>!!item,data:()=>item?.data||{}};",
  "}",
  "export async function getDocs(ref){",
  " const rows=state[ref.name]||[];",
  " return {docs:rows.map(item=>({id:item.id,ref:{path:ref.name+'/'+item.id},data:()=>item.data}))};",
  "}",
  "export function onSnapshot(ref,callback){watchers[ref.name]??=[];watchers[ref.name].push(callback);queueMicrotask(()=>callback(makeSnapshot(ref.name)));return ()=>{watchers[ref.name]=watchers[ref.name].filter(item=>item!==callback)}}",
  "export function serverTimestamp(){return new Date()}",
  "export async function runTransaction(db,callback){",
  " const updates=[],sets=[];",
  " const tx={",
  "  get:async ref=>{const [name,id]=ref.path.split('/');const item=(state[name]||[]).find(x=>x.id===id);return {exists:()=>!!item,data:()=>item?.data||{}}},",
  "  update:(ref,data)=>updates.push([ref,data]),",
  "  set:(ref,data)=>sets.push([ref,data])",
  " };",
  " await callback(tx);",
  " for(const [ref,data] of updates){const [name,id]=ref.path.split('/');const item=(state[name]||[]).find(x=>x.id===id);if(!item)throw new Error('Missing test document '+ref.path);item.data={...item.data,...data};}",
  " for(const [ref,data] of sets){const [name,id]=ref.path.split('/');state[name]??=[];state[name].push({id,data});}",
  " for(const name of new Set([...updates.map(([ref])=>ref.path.split('/')[0]),...sets.map(([ref])=>ref.path.split('/')[0])]))notify(name);",
  "}"
].join("\n");

const browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
  const page = await browser.newPage();
  page.on("dialog",dialog=>{console.log("Admin browser dialog:",dialog.message());return dialog.accept();});
  page.on("pageerror",error=>console.error("Admin browser page error:",error.message));
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:appModule}));
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:authModule}));
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:firestoreModule}));
  await page.goto("http://127.0.0.1:4173/tests/fixtures/admin-data-browser.html?admin=1");
  await page.waitForFunction(()=>document.getElementById("totalRevenue")?.textContent==="৳200");
  for(const [id,expected] of [["finances","নিশ্চিত অনলাইন বিক্রয়"],["analytics","POS Sales"],["marketing","Test Banner"],["discounts","TEST10"],["onlineStore","Mobile Service Center"],["shopChannel","Mobile Service Center"]]){
    await page.locator('#nav [data-page="'+id+'"]').click();
    await page.locator("#"+id+"Page").getByText(expected,{exact:false}).waitFor({state:"visible",timeout:5000});
  }
  await page.locator('#nav [data-page="pointOfSale"]').click();
  await page.locator("#posProductSelect").selectOption("101");
  await page.locator("#posQuantity").fill("2");
  await page.getByRole("button",{name:"তালিকায় যোগ করুন"}).click();
  await page.locator("#posCustomerName").fill("Walk-in test");
  await page.locator("#posPaymentMethod").selectOption("Cash");
  await page.getByRole("button",{name:"বিক্রয় সম্পন্ন করুন"}).click();
  await page.locator("#pointOfSalePage").getByText("sale-test-1").waitFor({state:"visible",timeout:5000});
  assert.equal(await page.evaluate(()=>globalThis.__firestoreTestState.products[0].data.stockQuantity),3);
  assert.equal(await page.evaluate(()=>globalThis.__firestoreTestState.posSales.length),1);
  assert.equal(await page.evaluate(()=>globalThis.__firestoreTestState.posSales[0].data.total),200);
  await page.waitForFunction(()=>document.getElementById("totalRevenue")?.textContent==="৳400");

  await page.evaluate(()=>{globalThis.__firestoreTestState.products[0].data.price=120;});
  await page.locator('#nav [data-page="pointOfSale"]').click();
  await page.locator("#posProductSelect option").filter({hasText:"৳120"}).waitFor({state:"attached"});
  await page.locator("#posProductSelect").selectOption("101");
  await page.locator("#posQuantity").fill("1");
  await page.getByRole("button",{name:"তালিকায় যোগ করুন"}).click();
  await page.waitForFunction(()=>document.getElementById("posCompleteSale")&&!document.getElementById("posCompleteSale").disabled);
  await page.evaluate(()=>{globalThis.__firestoreTestState.products[0].data.price=130;});
  await page.locator("#posCompleteSale").click();
  assert.equal(await page.evaluate(()=>globalThis.__firestoreTestState.posSales.length),1);
  assert.equal(await page.evaluate(()=>globalThis.__firestoreTestState.products[0].data.stockQuantity),3);

  const denied = await browser.newPage();
  denied.on("pageerror",error=>console.error("Non-admin browser page error:",error.message));
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:appModule}));
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:authModule}));
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:firestoreModule}));
  await denied.goto("http://127.0.0.1:4173/tests/fixtures/admin-data-browser.html?admin=0");
  await denied.locator('#nav [data-page="finances"]').click();
  await denied.waitForTimeout(300);
  assert.equal(await denied.locator("#financesPage").innerText(),"");
  await denied.close();

  const productsPage = await browser.newPage();
  productsPage.on("dialog",dialog=>dialog.accept());
  productsPage.on("pageerror",error=>console.error("Product management browser page error:",error.message));
  productsPage.on("console",message=>{if(message.type()==="error")console.error("Product management console error:",message.text());});
  productsPage.on("requestfailed",request=>console.error("Product management request failed:",request.url(),request.failure()?.errorText));
  await productsPage.goto("http://127.0.0.1:4173/tests/fixtures/product-management-browser.html");
  await productsPage.waitForTimeout(100);
  const productFixtureState=await productsPage.evaluate(()=>({table:!!document.getElementById("productsTable"),wrap:!!document.getElementById("mscProductTableWrap"),script:[...performance.getEntriesByType("resource")].some(x=>x.name.includes("product-management-v2.js")),tabs:document.getElementById("mscProductTabs")?.innerHTML||""}));
  console.log("Product fixture state:",JSON.stringify(productFixtureState));
  await productsPage.locator("#mscProductTabs").getByRole("tab",{name:/Drafts/}).click();
  assert.equal(await productsPage.locator('#productsTable tr input[value="101"]').isVisible(),false);
  assert.equal(await productsPage.locator('#productsTable tr input[value="202"]').isVisible(),true);
  await productsPage.locator("#mscProductSearch").fill("202");
  await productsPage.locator("#mscProductCategoryFilter").selectOption("Audio");
  await productsPage.locator('[data-product-view="grid"]').click();
  assert.equal(await productsPage.locator("#mscProductGrid").isVisible(),true);
  await productsPage.locator('#mscProductGrid input[value="202"]').check();
  await productsPage.locator('[data-product-view="list"]').click();
  assert.equal(await productsPage.locator("#mscProductTableWrap").isVisible(),true);
  await productsPage.locator('[data-product-view="grid"]').click();
  assert.equal(await productsPage.locator("#mscProductGrid").isVisible(),true);
  assert.equal(await productsPage.locator("#mscBulkBar").isVisible(),true);
  assert.equal(await productsPage.locator("#mscSelectedCount").innerText(),"1 selected");

  await productsPage.locator("#mscProductSearch").fill("");
  await productsPage.locator("#mscProductCategoryFilter").selectOption("");
  await productsPage.locator("#mscProductTabs").getByRole("tab",{name:/All/}).click();
  await productsPage.locator('#mscProductGrid input[value="101"]').check();
  assert.equal(await productsPage.locator("#mscSelectedCount").innerText(),"2 selected");
  await productsPage.locator("#mscBulkEdit").click();
  assert.equal(await productsPage.locator("#mscBulkEditModal").isVisible(),true);
  await productsPage.locator("#mscBulkStatus").selectOption("archived");
  await productsPage.locator("#mscBulkEditSave").click();
  assert.deepEqual(await productsPage.evaluate(()=>window.lastBulkEdit.ids),["202","101"]);
  assert.equal(await productsPage.evaluate(()=>window.lastBulkEdit.productStatus),"archived");

  await productsPage.waitForFunction(()=>document.getElementById("mscSelectedCount")?.textContent==="0 selected");
  await productsPage.locator('#mscProductGrid input[value="202"]').check();
  await productsPage.waitForFunction(()=>document.getElementById("mscSelectedCount")?.textContent==="1 selected"&&!document.getElementById("mscBulkBar")?.classList.contains("hidden"));
  const downloadPromise=productsPage.waitForEvent("download");
  await productsPage.locator("#mscBulkExport").click();
  const download=await downloadPromise;
  assert.match(download.suggestedFilename(),/selected-products\.csv/);
  await productsPage.locator("#mscBulkDelete").click();
  const deleted=await productsPage.evaluate(()=>window.lastBulkDelete.ids);
  assert.ok(deleted.length>=1);
  await productsPage.locator("#mscBulkClose").click().catch(()=>{});
  await productsPage.close();

  const designPage = await browser.newPage();
  const designErrors = [];
  designPage.on("pageerror", error => designErrors.push(error.message));
  await designPage.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:appModule}));
  await designPage.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:authModule}));
  const designFirestoreModule = firestoreModule.replace("stockQuantity:5,stock:5,inStock:true","stockQuantity:2,stock:2,inStock:true");
  await designPage.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js",route=>route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/javascript"},body:designFirestoreModule}));
  await designPage.goto("http://127.0.0.1:4173/tests/fixtures/admin-design-v4-browser.html?admin=1");
  try {
    await designPage.waitForFunction(()=>document.querySelectorAll("#mscSalesChart .msc-sales-day").length===7,{timeout:10000});
  } catch (error) {
    console.log("Admin design dashboard debug:", JSON.stringify(await designPage.evaluate(()=>({
      insight:!!document.getElementById("mscDashboardInsights"),
      chart:!!document.getElementById("mscSalesChart"),
      status:document.getElementById("mscSalesChartStatus")?.textContent||"",
      lowStock:document.getElementById("mscLowStockList")?.textContent||"",
      resources:[...performance.getEntriesByType("resource")].filter(x=>/admin-design-v4|firebase|firebase-config/.test(x.name)).map(x=>x.name)
    }))));
    console.log("Admin design page errors:", JSON.stringify(designErrors));
    throw error;
  }
  await designPage.locator("#mscLowStockList").getByText("Test Charger").waitFor({state:"visible"});
  assert.equal(await designPage.locator("#mscLowStockThreshold").inputValue(),"5");
  const contrastAudit = await designPage.evaluate(() => {
    const luminance = (color) => {
      const values = color.match(/[\d.]+/g)?.slice(0,3).map(Number) || [];
      if (values.length !== 3) return 0;
      const linear = values.map((v) => { const x=v/255; return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4; });
      return 0.2126*linear[0]+0.7152*linear[1]+0.0722*linear[2];
    };
    const ratio = (fg,bg) => { const a=luminance(fg),b=luminance(bg); return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05); };
    const audit = (dark) => {
      document.body.classList.toggle("light",!dark);
      const badge=document.createElement("span"); badge.className="msc-status-published"; badge.textContent="Published"; document.body.append(badge);
      const low=document.createElement("span"); low.className="msc-low-stock-count"; low.textContent="2 left"; document.body.append(low);
      const card=document.createElement("section");card.className="msc-insight-card";
      const muted=document.createElement("p");muted.textContent="Readable helper text";card.append(muted);
      const button=document.createElement("button");button.textContent="Save";
      const input=document.createElement("input");input.placeholder="Search";
      document.body.append(card,button,input);
      const result={
        body:ratio(getComputedStyle(document.body).color,getComputedStyle(document.body).backgroundColor),
        badge:ratio(getComputedStyle(badge).color,getComputedStyle(badge).backgroundColor),
        lowStock:ratio(getComputedStyle(low).color,getComputedStyle(low).backgroundColor),
        mutedText:ratio(getComputedStyle(muted).color,getComputedStyle(card).backgroundColor),
        buttonText:ratio(getComputedStyle(button).color,getComputedStyle(button).backgroundColor),
        inputText:ratio(getComputedStyle(input).color,getComputedStyle(input).backgroundColor)
      };
      badge.remove();low.remove();card.remove();button.remove();input.remove();return result;
    };
    return {light:audit(false),dark:audit(true)};
  });
  for (const theme of Object.values(contrastAudit)) for (const [surface,ratio] of Object.entries(theme)) {
    assert.ok(ratio>=4.5, `Text contrast below WCAG AA: ${surface}=${ratio.toFixed(2)}`);
  }
  const orderPager=designPage.locator('[data-msc-v4-pager="ordersTable"]');
  await orderPager.getByRole("button",{name:"Next"}).click();
  await orderPager.getByText("11–12 / 12").waitFor();
  const gridPager = designPage.locator('[data-msc-v4-grid-pager]');
  await gridPager.getByRole("button",{name:"Next"}).click();
  await gridPager.getByText("11–12 / 12").waitFor();
  assert.equal(await designPage.locator("#mscProductGrid .msc-product-card:visible").count(),2);
  const secondaryPager = designPage.locator('[data-msc-v4-pager^="mscV4DataTable"]');
  await secondaryPager.getByRole("button",{name:"Next"}).click();
  await secondaryPager.getByText("11–12 / 12").waitFor();
  const secondaryTable = designPage.locator("#dynamicPage table");
  await secondaryTable.locator("thead th").first().click();
  assert.equal(await secondaryTable.locator("tbody tr").first().locator("td").first().innerText(),"Finance 01");
  await designPage.locator("#ordersTable thead th").first().click();
  assert.equal(await designPage.locator("#ordersTable tbody tr").first().locator("td").first().innerText(),"Order 01");
  await designPage.locator("#mscV4BackupBtn").waitFor({state:"visible"});
  const backupDownloadPromise=designPage.waitForEvent("download");
  await designPage.locator("#mscV4BackupBtn").click();
  const backupDownload=await backupDownloadPromise;
  assert.ok(backupDownload.suggestedFilename().startsWith("mobile-service-center-backup-") && backupDownload.suggestedFilename().endsWith(".json"));
  const backupJson=JSON.parse(fs.readFileSync(await backupDownload.path(),"utf8"));
  assert.equal(backupJson.projectId,"gen-lang-client-0403862543");
  assert.equal(backupJson.collections.products.length,1);
  assert.equal(backupJson.collections.orders_all_paths.length,1);
  assert.equal(backupJson.collections.repair_bookings.length,1);
  assert.equal(await designPage.locator("#mscV4BackupStatus").innerText().then(t=>t.includes("ব্যাকআপ ফাইল তৈরি হয়েছে")),true);
  assert.deepEqual(designErrors,[]);
  await designPage.close();

  const uiPage = await browser.newPage();
  const uiErrors = [];
  uiPage.on("pageerror", error => uiErrors.push(error.message));
  await uiPage.goto("http://127.0.0.1:4173/tests/fixtures/admin-ui-v2-browser.html");
  await uiPage.locator('#nav [data-page="orders"]').click();
  await uiPage.locator("#ordersPage").waitFor({state:"visible"});
  await uiPage.locator('#nav [data-page="repairs"]').click();
  await uiPage.locator("#repairsPage").waitFor({state:"visible"});
  await uiPage.locator('#nav [data-page="settings"]').click();
  await uiPage.locator("#settingsPage").waitFor({state:"visible"});
  await uiPage.locator('#nav .msc-nav-footer [data-page="appControl"]').click();
  await uiPage.locator("#appControlPage").waitFor({state:"visible"});
  await uiPage.locator("#mscGlobalSearch").fill("Test Charger");
  await uiPage.locator("#productsPage").waitFor({state:"visible"});
  assert.equal(await uiPage.locator("#productsTable tbody tr").first().isVisible(),true);
  await uiPage.locator('button[aria-label="Notifications"]').click();
  assert.equal(await uiPage.locator("#mscNotificationPanel").evaluate(el=>el.classList.contains("open")),true);
  await uiPage.locator(".msc-profile-btn").click();
  assert.equal(await uiPage.locator("#mscProfilePanel").evaluate(el=>el.classList.contains("open")),true);
  await uiPage.locator(".msc-mobile-menu-toggle").click();
  assert.equal(await uiPage.locator("body").evaluate(el=>el.classList.contains("msc-sidebar-collapsed")),true);
  await uiPage.locator(".msc-stat-menu-btn").first().click();
  assert.equal(await uiPage.locator(".msc-stat-menu.open").count(),1);
  assert.equal(await uiPage.locator("#mscOrdersBadge").innerText(),"2");
  const productExportPromise=uiPage.waitForEvent("download");
  await uiPage.locator("#mscExportProductsBtn").click();
  const productExport=await productExportPromise;
  assert.match(productExport.suggestedFilename(),/mobile-service-center-products\.csv/);
  await uiPage.locator("#nav .msc-marketing-wrap > button[data-page=\"marketing\"]").click();
  assert.equal(await uiPage.locator("#mscMarketingSubmenu").evaluate(el=>el.classList.contains("open")),true);
  assert.deepEqual(uiErrors,[]);
  await uiPage.close();

  console.log("Admin Panel browser smoke tests: PASS (real-data pages, dashboard chart/low stock, table sorting/pagination, backup, navigation/toolbar, POS, product bulk actions and admin gate)");

} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
