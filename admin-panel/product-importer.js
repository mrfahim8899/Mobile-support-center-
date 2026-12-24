import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, collection, query, orderBy, limit, onSnapshot, doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";

const $ = (id) => document.getElementById(id);
const configResponse = await fetch("./firebase-config.json");
if (!configResponse.ok) throw new Error("Firebase config load failed.");
const shared = await configResponse.json();
const app = initializeApp(shared.firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, shared.firestoreDatabaseId);
const functions = getFunctions(app, "asia-south1");
const startImport = httpsCallable(functions, "startProductUrlImport");
const publishImport = httpsCallable(functions, "publishProductImportDraft");
let selectedDraftId = null;
let selectedDraft = null;
let stopJobs = null;

function status(id, message, error=false) {
  $(id).textContent = message || "";
  $(id).className = "status" + (error ? " error" : "");
}
function numberOrNull(value) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function safeText(value) { return typeof value === "string" ? value : ""; }
function requireAdmin(result) {
  if (result?.claims?.admin !== true) throw new Error("এই অ্যাকাউন্টে admin == true অনুমতি নেই।");
}
function renderJobs(snapshot) {
  const body = $("jobsBody");
  body.replaceChildren();
  if (snapshot.empty) {
    const row=document.createElement("tr"), cell=document.createElement("td");
    cell.colSpan=5;cell.textContent="এখনো কোনো Import Job নেই।";row.append(cell);body.append(row);return;
  }
  for (const item of snapshot.docs) {
    const data=item.data(), row=document.createElement("tr");
    const url=document.createElement("td");url.textContent=data.sourceUrl||"";
    const job=document.createElement("td");job.innerHTML='<span class="pill"></span>';job.firstChild.textContent=data.jobStatus||"queued";
    const product=document.createElement("td");product.textContent=data.productStatus||"draft";
    const updated=document.createElement("td");updated.textContent=data.updatedAt?.toDate?.().toLocaleString()||data.createdAt?.toDate?.().toLocaleString()||"—";
    const action=document.createElement("td");
    if(data.draftId){const button=document.createElement("button");button.textContent="Review Draft";button.addEventListener("click",()=>openDraft(data.draftId));action.append(button);}
    else if(data.jobStatus==="failed"){action.textContent=data.manualEntryRequired?"Manual entry required":(data.error||"Failed");}
    row.append(url,job,product,updated,action);body.append(row);
  }
}
async function openDraft(id) {
  selectedDraftId=id;
  const snap=await getDoc(doc(db,"productImportDrafts",id));
  if(!snap.exists()) { status("editorStatus","Draft পাওয়া যায়নি।",true);return; }
  selectedDraft=snap.data();
  $("editorPanel").classList.remove("hidden");
  $("draftMeta").textContent="Source: "+selectedDraft.sourceUrl+" • Job: "+selectedDraft.jobStatus+" • Product: "+selectedDraft.productStatus;
  $("warnings").textContent=(selectedDraft.warnings||[]).join(" • ")||"কোনো সতর্কতা নেই।";
  $("fieldSources").textContent=JSON.stringify(selectedDraft.fieldSources||{},null,2);
  $("draftImages").replaceChildren();
  for(const url of selectedDraft.images||[]){const img=document.createElement("img");img.src=url;img.alt="সংরক্ষিত Product Image";$("draftImages").append(img);}
  $("titleEn").value=safeText(selectedDraft.title_en);$("titleBn").value=safeText(selectedDraft.title_bn);
  $("brand").value=safeText(selectedDraft.brand);$("sku").value=safeText(selectedDraft.sku);
  $("category").value=selectedDraft.category||"Other";$("barcode").value=safeText(selectedDraft.barcode);
  $("sourcePrice").value=selectedDraft.sourcePrice??"";$("sourceCurrency").value=selectedDraft.sourceCurrency||"";
  $("costPrice").value=selectedDraft.costPrice??"";$("mrp").value=selectedDraft.mrp??"";
  $("sellingPrice").value=selectedDraft.sellingPrice??"";$("stock").value=selectedDraft.stock??"";
  $("warranty").value=safeText(selectedDraft.warranty);$("compatibleModels").value=Array.isArray(selectedDraft.compatibleModels)?selectedDraft.compatibleModels.join(", "):"";
  $("descEn").value=safeText(selectedDraft.shortDesc_en);$("descBn").value=safeText(selectedDraft.shortDesc_bn);
  $("specs").value=JSON.stringify(selectedDraft.specs||{},null,2);
  $("publishBtn").disabled=selectedDraft.productStatus!=="draft"||selectedDraft.jobStatus!=="needs_review";
  status("editorStatus","");
  $("editorPanel").scrollIntoView({behavior:"smooth",block:"start"});
}
function draftChanges() {
  let specs={};
  try { specs=JSON.parse($("specs").value||"{}"); } catch { throw new Error("Specifications অবশ্যই সঠিক JSON হতে হবে।"); }
  if(!specs||Array.isArray(specs)||typeof specs!=="object") throw new Error("Specifications JSON key-value object হতে হবে।");
  const stock=numberOrNull($("stock").value);
  if(stock!==null&&(!Number.isInteger(stock)||stock<0)) throw new Error("Stock অবশ্যই শূন্য বা ধনাত্মক পূর্ণসংখ্যা হতে হবে।");
  return {
    title_en:$("titleEn").value.trim()||null,title_bn:$("titleBn").value.trim()||null,
    brand:$("brand").value.trim()||null,sku:$("sku").value.trim()||null,
    category:$("category").value,barcode:$("barcode").value.trim()||null,
    costPrice:numberOrNull($("costPrice").value),mrp:numberOrNull($("mrp").value),
    sellingPrice:numberOrNull($("sellingPrice").value),stock,
    warranty:$("warranty").value.trim()||null,
    compatibleModels:(()=>{const values=$("compatibleModels").value.split(",").map(v=>v.trim()).filter(Boolean);return values.length?values:null;})(),
    shortDesc_en:$("descEn").value.trim()||null,shortDesc_bn:$("descBn").value.trim()||null,specs:Object.keys(specs).length?specs:null
  };
}
$("loginBtn").addEventListener("click",async()=>{
  status("loginStatus","Signing in…");
  try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);status("loginStatus","");}
  catch(e){status("loginStatus",e.message,true);}
});
$("signOutBtn").addEventListener("click",()=>signOut(auth));
$("startBtn").addEventListener("click",async()=>{
  const sourceUrl=$("sourceUrl").value.trim();
  if(!sourceUrl){status("startStatus","Product URL দিন।",true);return;}
  $("startBtn").disabled=true;status("startStatus","Queue-তে পাঠানো হচ্ছে…");
  try{const result=await startImport({sourceUrl});status("startStatus","Queue হয়েছে। Job ID: "+result.data.jobId);$("sourceUrl").value="";}
  catch(e){status("startStatus",e.message,true);}
  finally{$("startBtn").disabled=false;}
});
$("refreshBtn").addEventListener("click",()=>location.reload());
$("saveDraftBtn").addEventListener("click",async()=>{
  if(!selectedDraftId)return;
  try{const changes=draftChanges();await updateDoc(doc(db,"productImportDrafts",selectedDraftId),{...changes,updatedAt:new Date()});selectedDraft={...selectedDraft,...changes};status("editorStatus","Draft সংরক্ষণ হয়েছে।");}
  catch(e){status("editorStatus",e.message,true);}
});
$("publishBtn").addEventListener("click",async()=>{
  if(!selectedDraftId)return;
  try{
    const changes=draftChanges();
    await updateDoc(doc(db,"productImportDrafts",selectedDraftId),{...changes,updatedAt:new Date()});
    const result=await publishImport({draftId:selectedDraftId});
    status("editorStatus","Product Publish হয়েছে। Product ID: "+result.data.productId);
    $("publishBtn").disabled=true;
  }catch(e){status("editorStatus",e.message,true);}
});
onAuthStateChanged(auth,async(user)=>{
  if(stopJobs){stopJobs();stopJobs=null;}
  $("loginPanel").classList.toggle("hidden",!!user);
  $("appPanel").classList.add("hidden");
  if(!user)return;
  try{
    const result=await user.getIdTokenResult(true);requireAdmin(result);
    $("appPanel").classList.remove("hidden");
    stopJobs=onSnapshot(query(collection(db,"productImportJobs"),orderBy("createdAt","desc"),limit(30)),renderJobs,(e)=>status("startStatus",e.message,true));
  }catch(e){await signOut(auth);status("loginStatus",e.message,true);}
});
