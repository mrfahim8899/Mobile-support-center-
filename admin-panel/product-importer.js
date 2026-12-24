import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const API = "https://msc-product-importer.fahimpekua87.workers.dev";
const configResponse = await fetch("./firebase-config.json");
if (!configResponse.ok) throw new Error("Firebase config load failed.");
const shared = await configResponse.json();
const app = initializeApp(shared.firebaseConfig);
const auth = getAuth(app);
let selectedDraftId = null;
let selectedDraft = null;
let pollHandle = null;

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
async function api(path, options={}) {
  const user=auth.currentUser;
  if(!user)throw new Error("Admin sign-in required.");
  const token=await user.getIdToken();
  const response=await fetch(API+path,{...options,headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json",...(options.headers||{})}});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||result.ok===false)throw new Error(result.error||"Importer request failed ("+response.status+").");
  return result;
}
function renderJobs(jobs) {
  const body=$("jobsBody");body.replaceChildren();
  if(!jobs.length){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=5;cell.textContent="এখনো কোনো Import Job নেই।";row.append(cell);body.append(row);return;}
  for(const data of jobs){
    const row=document.createElement("tr");
    const url=document.createElement("td");url.textContent=data.source_url||"";
    const job=document.createElement("td");job.textContent=data.job_status||"queued";
    const product=document.createElement("td");product.textContent=data.product_status||"draft";
    const updated=document.createElement("td");updated.textContent=data.updated_at?new Date(data.updated_at).toLocaleString():"—";
    const action=document.createElement("td");
    if(data.draft_id){const button=document.createElement("button");button.textContent="Review Draft";button.addEventListener("click",()=>openDraft(data.draft_id));action.append(button);}
    else if(data.job_status==="failed"){action.textContent=data.manual_entry_required?"Manual entry required":(data.error||"Failed");}
    row.append(url,job,product,updated,action);body.append(row);
  }
}
async function loadJobs() {
  try{const result=await api("/jobs");renderJobs(result.jobs||[]);}
  catch(e){status("startStatus",e.message,true);}
}
async function openDraft(id) {
  selectedDraftId=id;
  try{
    const result=await api("/drafts/"+id);selectedDraft=result.draft;
    $("editorPanel").classList.remove("hidden");
    $("draftMeta").textContent="Source: "+selectedDraft.sourceUrl+" • Job: needs_review • Product: "+(selectedDraft.productStatus||"draft");
    $("warnings").textContent=(selectedDraft.warnings||[]).join(" • ")||"কোনো সতর্কতা নেই।";
    $("fieldSources").textContent=JSON.stringify(selectedDraft.fieldSources||{},null,2);
    $("draftImages").replaceChildren();
    if(selectedDraft.imageCandidate){const link=document.createElement("a");link.href=selectedDraft.imageCandidate;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open source image candidate";$("draftImages").append(link);} if(selectedDraft.imageUrl){const img=document.createElement("img");img.src=selectedDraft.imageUrl;img.alt="Imported product image";$("draftImages").prepend(img);}
    $("titleEn").value=safeText(selectedDraft.title_en);$("titleBn").value=safeText(selectedDraft.title_bn);
    $("brand").value=safeText(selectedDraft.brand);$("sku").value=safeText(selectedDraft.sku);
    $("category").value=selectedDraft.category||"Other";$("barcode").value=safeText(selectedDraft.barcode);
    $("sourcePrice").value=selectedDraft.sourcePrice??"";$("sourceCurrency").value=selectedDraft.sourceCurrency||"";
    $("costPrice").value=selectedDraft.costPrice??"";$("mrp").value=selectedDraft.mrp??"";
    $("sellingPrice").value=selectedDraft.sellingPrice??"";$("stock").value=selectedDraft.stock??"";
    $("warranty").value=safeText(selectedDraft.warranty);$("compatibleModels").value=Array.isArray(selectedDraft.compatibleModels)?selectedDraft.compatibleModels.join(", "):"";
    $("descEn").value=safeText(selectedDraft.shortDesc_en);$("descBn").value=safeText(selectedDraft.shortDesc_bn);
    $("specs").value=JSON.stringify(selectedDraft.specs||{},null,2);
    $("imageUrl").value=safeText(selectedDraft.imageUrl);
    $("publishBtn").disabled=selectedDraft.productStatus==="published";
    $("deleteDraftBtn").disabled=selectedDraft.productStatus==="published";
    status("editorStatus","");
    $("editorPanel").scrollIntoView({behavior:"smooth",block:"start"});
  }catch(e){status("editorStatus",e.message,true);}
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
    shortDesc_en:$("descEn").value.trim()||null,shortDesc_bn:$("descBn").value.trim()||null,
    specs:Object.keys(specs).length?specs:null,imageUrl:$("imageUrl").value.trim()||null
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
  try{const result=await api("/jobs",{method:"POST",body:JSON.stringify({sourceUrl})});status("startStatus","Queue হয়েছে। Job ID: "+result.jobId);$("sourceUrl").value="";await loadJobs();}
  catch(e){status("startStatus",e.message,true);}
  finally{$("startBtn").disabled=false;}
});
$("refreshBtn").addEventListener("click",loadJobs);
$("saveDraftBtn").addEventListener("click",async()=>{
  if(!selectedDraftId)return;
  try{const changes=draftChanges();const result=await api("/drafts/"+selectedDraftId,{method:"PUT",body:JSON.stringify(changes)});selectedDraft=result.draft;status("editorStatus","Draft সংরক্ষণ হয়েছে।");}
  catch(e){status("editorStatus",e.message,true);}
});
$("deleteDraftBtn").addEventListener("click",async()=>{
  if(!selectedDraftId)return;
  if(!window.confirm("এই unpublished Draft এবং তার Import Job স্থায়ীভাবে মুছে ফেলবেন?"))return;
  $("deleteDraftBtn").disabled=true;
  try{
    await api("/drafts/"+selectedDraftId,{method:"DELETE"});
    selectedDraftId=null;selectedDraft=null;
    $("editorPanel").classList.add("hidden");
    status("startStatus","Draft মুছে ফেলা হয়েছে।");
    await loadJobs();
  }catch(e){status("editorStatus",e.message,true);$("deleteDraftBtn").disabled=false;}
});
$("publishBtn").addEventListener("click",async()=>{
  if(!selectedDraftId)return;
  try{
    const changes=draftChanges();
    await api("/drafts/"+selectedDraftId,{method:"PUT",body:JSON.stringify(changes)});
    const result=await api("/drafts/"+selectedDraftId+"/publish",{method:"POST",body:"{}"});
    status("editorStatus","Product Publish হয়েছে। Product ID: "+result.productId);
    $("publishBtn").disabled=true;await loadJobs();
  }catch(e){status("editorStatus",e.message,true);}
});
onAuthStateChanged(auth,async(user)=>{
  if(pollHandle){clearInterval(pollHandle);pollHandle=null;}
  $("loginPanel").classList.toggle("hidden",!!user);
  $("appPanel").classList.add("hidden");
  if(!user)return;
  try{
    const result=await user.getIdTokenResult(true);
    if(result.claims?.admin!==true)throw new Error("এই অ্যাকাউন্টে admin == true অনুমতি নেই।");
    $("appPanel").classList.remove("hidden");await loadJobs();
    pollHandle=setInterval(loadJobs,10000);
  }catch(e){await signOut(auth);status("loginStatus",e.message,true);}
});
