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

const appModule = [
  "let app=null;",
  "export function getApps(){return app?[app]:[]}",
  "export function getApp(){return app}",
  "export function initializeApp(config){app={options:config};return app}"
].join("\n");
const authModule = [
  "export function getAuth(){return {}}",
  "export function onAuthStateChanged(auth,callback){",
  " const admin=new URLSearchParams(location.search).get('admin')!=='0';",
  " queueMicrotask(()=>callback(admin?{uid:'test-admin',getIdTokenResult:async()=>({claims:{admin:true}})}:{uid:'ordinary-user',getIdTokenResult:async()=>({claims:{}})}));",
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
  "export function getFirestore(){return state}",
  "export function collection(db,name){return {kind:'collection',name}}",
  "export function collectionGroup(db,name){return {kind:'group',name}}",
  "export function doc(db,...args){",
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
  "}"
].join("\n");

const browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
  const page = await browser.newPage();
  page.on("dialog",dialog=>dialog.accept());
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:appModule}));
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:authModule}));
  await page.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:firestoreModule}));
  await page.goto("http://127.0.0.1:4173/tests/fixtures/admin-data-browser.html?admin=1");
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

  const denied = await browser.newPage();
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:appModule}));
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:authModule}));
  await denied.route("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js",route=>route.fulfill({status:200,contentType:"text/javascript",body:firestoreModule}));
  await denied.goto("http://127.0.0.1:4173/tests/fixtures/admin-data-browser.html?admin=0");
  await denied.locator('#nav [data-page="finances"]').click();
  await denied.waitForTimeout(300);
  assert.equal(await denied.locator("#financesPage").innerText(),"");
  await denied.close();
  console.log("Admin data browser smoke tests: PASS (7 pages, transactional POS stock deduction, non-admin gate)");
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
