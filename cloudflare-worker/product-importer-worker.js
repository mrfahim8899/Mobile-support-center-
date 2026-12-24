const PROJECT_ID = "gen-lang-client-0403862543";
const DATABASE_ID = "ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2";
const CLOUDINARY_CLOUD_NAME = "yzsx34jh";
const CORS_ORIGINS = new Set(["https://mrfahim8899.github.io", "https://mobile-service-center-admin-panel.vercel.app"]);
const MAX_HTML = 1_500_000;
let jwksCache = null;
let jwksExpires = 0;

const json = (body, status = 200, origin = "") => {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Origin", "X-Content-Type-Options": "nosniff" });
  if (CORS_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return new Response(JSON.stringify(body), { status, headers });
};
const clean = (v, n = 500) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "";
const nullOrString = v => clean(v, 1000) || null;
const money = v => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[^0-9.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
const isPlaceholderText = v => ["", "n/a", "na", "unknown", "unspecified", "not available", "not applicable", "placeholder"].includes(clean(v).toLowerCase());
function isCloudinaryUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["res.cloudinary.com", "cloudinary.com"].includes(url.hostname.toLowerCase()) &&
      !/placeholder|no[-_ ]?image|logo/i.test(url.pathname);
  } catch { return false; }
}
const isPrivateIp = host => /^(localhost|.*\.localhost|.*\.local|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|\[fc|\[fd|\[fe80)/i.test(host);
function safeExternalHttpsUrl(raw, base) {
  try {
    const u=new URL(raw,base);
    if(u.protocol!=="https:"||u.username||u.password||u.port||isPrivateIp(u.hostname)||!u.hostname.includes(".")||/^\d+(?:\.\d+){3}$/.test(u.hostname)||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname))return null;
    return u;
  } catch { return null; }
}
function validateProductUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("সঠিক Product URL দিন।"); }
  if (u.protocol !== "https:" || u.username || u.password || u.port || isPrivateIp(u.hostname) || !u.hostname.includes(".") || /^\d+(?:\.\d+){3}$/.test(u.hostname) || !/^[a-z0-9.-]+$/i.test(u.hostname) || (u.pathname === "/" && !u.search)) {
    throw new Error("যেকোনো Public HTTPS Product Page URL দিন। Local/private/IP URL গ্রহণযোগ্য নয়।");
  }
  u.hash = "";
  return u.toString();
}
function b64url(s) { return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0)); }
async function firebaseKeys() {
  if (jwksCache && Date.now() < jwksExpires) return jwksCache;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!r.ok) throw new Error("Firebase signing keys unavailable");
  jwksCache = await r.json(); jwksExpires = Date.now() + 30 * 60 * 1000; return jwksCache;
}
async function requireAdmin(request) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || token.length > 10000) throw new Error("Admin sign-in required.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Firebase ID token.");
  const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  if (header.alg !== "RS256" || !header.kid || claims.aud !== PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
      !claims.sub || claims.sub.length > 128 || !Number.isFinite(claims.exp) || !Number.isFinite(claims.iat) || claims.exp * 1000 <= Date.now() || claims.iat * 1000 > Date.now() + 60000 || claims.admin !== true) {
    throw new Error("এই অ্যাকাউন্টে admin == true অনুমতি নেই।");
  }
  const key = (await firebaseKeys()).keys.find(k => k.kid === header.kid);
  if (!key) throw new Error("Firebase signing key not found.");
  const cryptoKey = await crypto.subtle.importKey("jwk", key, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, b64url(parts[2]), signed)) throw new Error("Firebase ID token signature invalid.");
  return { uid: claims.sub, token };
}
function htmlText(s) { return clean(s.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " "), 1500); }
function meta(html, key) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const name = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    const value = tag.match(/content=["']([^"']*)["']/i)?.[1];
    if (name?.toLowerCase() === key.toLowerCase() && value) return value;
  }
  return "";
}
async function readHtmlLimited(response, maxBytes = MAX_HTML) {
  if (!response.body) throw new Error("Product page response body is empty.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Product page size limit exceeded.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}
function parsePage(html, sourceUrl) {
  const out = { jobStatus:"needs_review", productStatus:"draft", title_en:null, title_bn:null, brand:null, sku:null, category:"Other", barcode:null, sourcePrice:null, sourceCurrency:null, currency:"BDT", costPrice:null, mrp:null, sellingPrice:null, stock:null, warranty:null, compatibleModels:null, shortDesc_en:null, shortDesc_bn:null, specs:{}, variants:null, images:[], imageStatus:"missing", sourceAvailability:null, fieldSources:{}, sourceUrl, imageCandidate:null, warnings:[] };
  const add=(field,value,source)=>{ if(value!==null&&value!==undefined&&value!==""){out[field]=value;out.fieldSources[field]=source;} };
  const nodes=[];
  const visit=value=>{
    if(Array.isArray(value)){for(const item of value)visit(item);return;}
    if(!value||typeof value!=="object")return;
    nodes.push(value);
    if(value["@graph"])visit(value["@graph"]);
    if(value.itemListElement)visit(value.itemListElement);
    if(value.item)visit(value.item);
  };
  for(const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{visit(JSON.parse(match[1]));}catch{}
  }
  const product=nodes.find(x=>String(x["@type"]||"").toLowerCase().split(/[ ,]/).some(t=>t==="product"||t.endsWith(":product")));
  if(product){
    add("title_en",clean(product.name,180),"JSON-LD Product.name");
    add("brand",clean(typeof product.brand==="string"?product.brand:product.brand?.name,80),"JSON-LD Product.brand");
    add("sku",clean(product.sku||product.mpn||product.model,120),"JSON-LD Product.sku/mpn/model");
    add("barcode",clean(product.gtin13||product.gtin12||product.gtin14||product.gtin8||product.gtin,80),"JSON-LD Product.gtin");
    add("shortDesc_en",clean(product.description,1000),"JSON-LD Product.description");
    add("warranty",clean(product.warranty?.name||product.warranty,120),"JSON-LD Product.warranty");
    const offer=Array.isArray(product.offers)?product.offers[0]:product.offers;
    if(offer){
      add("sourcePrice",money(offer.price||offer.lowPrice),"JSON-LD Offer.price");
      add("sourceCurrency",clean(offer.priceCurrency,8).toUpperCase(),"JSON-LD Offer.priceCurrency");
      add("sourceAvailability",clean(String(offer.availability||"").split("/").pop(),50),"JSON-LD Offer.availability");
    }
    const category=clean(product.category,100);
    if(category){add("category",classifyCategory(category),"JSON-LD Product.category");}
    const properties=Array.isArray(product.additionalProperty)?product.additionalProperty:[];
    for(const p of properties){const k=clean(p?.name,80),v=clean(typeof p?.value==="object"?p.value?.value:p?.value,300);if(k&&v)out.specs[k]=v;}
    const imageValues=Array.isArray(product.image)?product.image:[product.image];
    for(const value of imageValues){
      const raw=typeof value==="string"?value:value?.url||value?.contentUrl;
      const u=safeExternalHttpsUrl(raw,sourceUrl);if(u&&!out.images.includes(u.toString()))out.images.push(u.toString());
    }
    out.imageCandidate=out.images[0]||null;
  }
  if(!out.title_en)add("title_en",htmlText(meta(html,"og:title")||meta(html,"twitter:title")||html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||""),"OpenGraph/title");
  if(!out.shortDesc_en)add("shortDesc_en",htmlText(meta(html,"og:description")||meta(html,"description")),"OpenGraph/meta description");
  if(!out.brand)add("brand",clean(meta(html,"product:brand")||meta(html,"brand"),80),"meta brand");
  if(!out.sku)add("sku",clean(meta(html,"product:retailer_item_id")||meta(html,"sku"),120),"meta sku");
  if(!out.sourcePrice)add("sourcePrice",money(meta(html,"product:price:amount")||meta(html,"og:price:amount")),"OpenGraph product price");
  if(!out.sourceCurrency)add("sourceCurrency",clean(meta(html,"product:price:currency")||meta(html,"og:price:currency"),8).toUpperCase(),"OpenGraph currency");
  if(out.category==="Other"){
    const category=meta(html,"product:category")||meta(html,"og:category")||meta(html,"article:section")||out.title_en||"";
    if(category)add("category",classifyCategory(category),"meta/title category heuristic");
  }
  if(!out.imageCandidate){
    const candidate=meta(html,"og:image")||meta(html,"twitter:image");
    const u=safeExternalHttpsUrl(candidate,sourceUrl);if(candidate&&u){out.imageCandidate=u.toString();out.images.push(u.toString());}
  }
  if(!Object.keys(out.specs).length){
    for(const row of html.matchAll(/<(?:tr|li)[^>]*>[\s\S]*?<\/(?:tr|li)>/gi)){
      const cells=[...row[0].matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map(x=>htmlText(x[1]));
      if(cells.length===2&&cells[0]&&cells[1]&&cells[0].length<80&&cells[1].length<300)out.specs[cells[0]]=cells[1];
    }
  }
  if(!out.title_en)out.warnings.push("Product title could not be extracted.");
  if(!out.brand)out.warnings.push("Brand needs manual verification.");
  if(!out.sourcePrice)out.warnings.push("Source price unavailable; left null.");
  if(!out.imageCandidate)out.warnings.push("Product image unavailable; source page did not expose an image.");
  return out;
}
function classifyCategory(value){
  const v=String(value||"").toLowerCase();
  if(/charger|adapter|power adapter|gan/.test(v))return "Charger";
  if(/cable|cord|wire/.test(v))return "Cable";
  if(/cover|case|back cover/.test(v))return "Cover";
  if(/glass|screen protector|tempered/.test(v))return "Glass";
  if(/audio|earbud|headphone|headset|speaker|bluetooth/.test(v))return "Audio";
  if(/power.?bank|portable battery/.test(v))return "PowerBank";
  return "Other";
}
async function processJob(message, env) {
  const { id, sourceUrl } = message.body;
  const now = Date.now();
  const existingDraft = await env.DB.prepare("SELECT id FROM import_drafts WHERE id=?").bind(id).first();
  if (existingDraft) return;
  await env.DB.prepare("UPDATE import_jobs SET job_status='fetching', updated_at=? WHERE id=? AND job_status IN ('queued','fetching')").bind(now, id).run();
  try {
    const url = validateProductUrl(sourceUrl);
    const response = await fetch(url, { redirect: "manual", headers: { "User-Agent": "MobileServiceCenterProductImporter/1.0 (+admin catalog import)", "Accept": "text/html,application/xhtml+xml" }, signal: AbortSignal.timeout(15000) });
    if ([301,302,303,307,308].includes(response.status)) throw new Error("Redirect blocked. Please use the final public HTTPS product URL.");
    if (response.status === 403 || response.status === 429) throw new Error("403/Rate limit: CAPTCHA বা Access Restriction bypass করা হয়নি। Manual Entry প্রয়োজন।");
    if (!response.ok) throw new Error("Product page returned HTTP " + response.status + ".");
    const type = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) throw new Error("URL HTML Product page নয়।");
    const html = await readHtmlLimited(response, MAX_HTML);
    if (/captcha|verify you are human|access denied|cloudflare ray id/i.test(html.slice(0, 200000))) throw new Error("CAPTCHA/Challenge detected. No bypass; Manual Entry required.");
    const draft = parsePage(html, url);
    if (draft.imageCandidate && env.CLOUDINARY_UPLOAD_PRESET) {
      try {
        const imageResponse=await fetch(draft.imageCandidate,{redirect:"manual",signal:AbortSignal.timeout(15000)});
        const imageType=imageResponse.headers.get("content-type")||"";
        if(imageResponse.ok&&/^image\/(jpeg|png|webp|gif|avif)/i.test(imageType)){
          const blob=await imageResponse.blob();
          if(blob.size<=8*1024*1024){
            const form=new FormData();form.append("file",blob,"product-image");form.append("upload_preset",env.CLOUDINARY_UPLOAD_PRESET);form.append("folder","mobile-service-center/imported-products");
            const uploadedResponse=await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,{method:"POST",body:form,signal:AbortSignal.timeout(20000)});
            const uploaded=await uploadedResponse.json().catch(()=>({}));
            if(uploadedResponse.ok&&uploaded.secure_url&&isCloudinaryUrl(uploaded.secure_url)){draft.imageUrl=uploaded.secure_url;draft.imageStatus="verified";draft.images=[uploaded.secure_url];draft.fieldSources.imageUrl="Cloudinary upload from source image";}
            else draft.warnings.push("Cloudinary upload failed; source image candidate retained.");
          } else draft.warnings.push("Source image exceeds 8 MB; automatic upload skipped.");
        } else draft.warnings.push("Source image could not be fetched as a public image.");
      } catch { draft.warnings.push("Automatic Cloudinary upload failed; source image candidate retained."); }
    } else if(draft.imageCandidate) draft.warnings.push("One-time Cloudinary unsigned upload preset configuration is required for automatic image upload.");
    await env.DB.prepare("INSERT INTO import_drafts (id,source_url,created_by,data_json,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .bind(id, url, message.body.createdBy, JSON.stringify(draft), now, now).run();
    await env.DB.prepare("UPDATE import_jobs SET job_status='needs_review', draft_id=?, updated_at=? WHERE id=?").bind(id, now, id).run();
  } catch (e) {
    const error = clean(e?.message || "Import failed.", 500);
    const manual = /403|CAPTCHA|challenge|rate limit|Access Restriction/i.test(error);
    await env.DB.prepare("UPDATE import_jobs SET job_status='failed', error=?, manual_entry_required=?, updated_at=? WHERE id=?")
      .bind(error, manual ? 1 : 0, Date.now(), id).run();
  }
}
const toFs = value => {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFs) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k,v]) => [k,toFs(v)])) } };
};
const firestoreName = (collection, id) => `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${collection}/${encodeURIComponent(id)}`;
async function firestoreHasMatch(token, collection, field, value) {
  if (!value) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:runQuery`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: toFs(value) } },
      limit: 1
    }})
  });
  if (!response.ok) throw new Error("Firestore duplicate check failed.");
  const rows = await response.json();
  return Array.isArray(rows) && rows.some(row => row.document);
}
async function firestoreCommit(token, writes) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:commit`, {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ writes })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(clean(data.error?.message || "Firestore publish failed.", 500));
  return data;
}
async function publishDraft(request, env, auth, id, origin) {
  const row = await env.DB.prepare("SELECT data_json FROM import_drafts WHERE id=?").bind(id).first();
  if (!row) return json({ ok:false, error:"Draft পাওয়া যায়নি।" },404,origin);
  const d = JSON.parse(row.data_json);
  if (d.productStatus !== "draft" || d.jobStatus !== "needs_review") return json({ok:false,error:"শুধু Review সম্পন্ন Draft Publish করা যাবে।"},409,origin);
  if (isPlaceholderText(d.title_en) || isPlaceholderText(d.brand) || !d.category || !money(d.costPrice) || !money(d.sellingPrice)) return json({ok:false,error:"Title, Brand, Category, Cost Price এবং Selling Price পূরণ করুন।"},400,origin);
  if (!isCloudinaryUrl(d.imageUrl)) return json({ok:false,error:"Publish-এর আগে verified Cloudinary Product Image URL দিন।"},400,origin);
  if (d.mrp != null && (!money(d.mrp) || d.mrp <= d.sellingPrice)) return json({ok:false,error:"MRP অবশ্যই Selling Price-এর চেয়ে বেশি হতে হবে।"},400,origin);
  const exists = await env.DB.prepare("SELECT product_id FROM published_sources WHERE source_url=? OR (? IS NOT NULL AND sku=?) OR (? IS NOT NULL AND barcode=?)")
    .bind(d.sourceUrl,d.sku||null,d.sku||null,d.barcode||null,d.barcode||null).first();
  if (exists) return json({ok:false,error:"Source URL/SKU/Barcode আগে Import হয়েছে; overwrite বন্ধ।"},409,origin);
  const [sourceExists, skuModelExists, skuLegacyExists, barcodeExists, privateSourceExists] = await Promise.all([
    firestoreHasMatch(auth.token, "productImportPrivate", "sourceUrl", d.sourceUrl),
    firestoreHasMatch(auth.token, "products", "modelSku", d.sku),
    firestoreHasMatch(auth.token, "products", "sku", d.sku),
    firestoreHasMatch(auth.token, "products", "barcode", d.barcode),
    firestoreHasMatch(auth.token, "productImportPrivate", "barcode", d.barcode)
  ]);
  if (sourceExists || skuModelExists || skuLegacyExists || barcodeExists || privateSourceExists) {
    return json({ok:false,error:"এই Source URL/SKU/Barcode-এর Product আগে থেকেই আছে; overwrite বন্ধ।"},409,origin);
  }
  const productId = String(Date.now());
  const product = {
    id:Number(productId), name:d.title_en, title_bn:d.title_bn||null, brand:d.brand, modelSku:d.sku||null,
    warranty:d.warranty||null, specifications:d.specs||{}, description:d.shortDesc_en||"", price:d.sellingPrice,
    currency:"BDT", originalPrice:money(d.mrp), category:d.category, type:d.category==="Charger"?"chg":d.category==="Cable"?"cab":d.category==="Cover"?"cas":d.category==="PowerBank"?"pb":d.category==="Audio"?"bud":"std",
    productSubcategory:d.category, imageUrl:d.imageUrl, images:[d.imageUrl], stockQuantity:Number.isInteger(d.stock)?d.stock:null,
    stock:Number.isInteger(d.stock)?d.stock:null, inStock:Number.isInteger(d.stock)?d.stock>0:null,
    compatiblePartModels:Array.isArray(d.compatibleModels)?d.compatibleModels:[], shortDesc_bn:d.shortDesc_bn||null, productStatus:"published"
  };
  const productWrite = { update:{name:firestoreName("products",productId),fields:Object.fromEntries(Object.entries(product).map(([k,v])=>[k,toFs(v)]))}, currentDocument:{exists:false} };
  try {
    await env.DB.prepare("INSERT INTO published_sources (source_url,sku,barcode,product_id,created_at) VALUES (?,?,?,?,?)")
      .bind(d.sourceUrl,d.sku||null,d.barcode||null,productId,Date.now()).run();
  } catch {
    return json({ok:false,error:"এই Source URL/SKU/Barcode-এর Product ইতিমধ্যে Import হয়েছে; overwrite বন্ধ।"},409,origin);
  }
  try { await firestoreCommit(auth.token,[productWrite]); }
  catch(e) {
    await env.DB.prepare("DELETE FROM published_sources WHERE product_id=?").bind(productId).run();
    return json({ok:false,error:e.message},409,origin);
  }
  await env.DB.prepare("UPDATE import_jobs SET job_status='imported', product_status='published', updated_at=? WHERE id=?").bind(Date.now(),id).run();
  d.productStatus="published"; d.publishedProductId=productId;
  await env.DB.prepare("UPDATE import_drafts SET data_json=?,updated_at=? WHERE id=?").bind(JSON.stringify(d),Date.now(),id).run();
  return json({ok:true,productId},200,origin);
}
export default {
  async fetch(request, env) {
    const origin=request.headers.get("Origin")||"";
    if(request.method==="OPTIONS") return CORS_ORIGINS.has(origin)?new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"86400","Vary":"Origin"}}):json({ok:false,error:"Origin not allowed"},403);
    if(origin&&!CORS_ORIGINS.has(origin)) return json({ok:false,error:"Origin not allowed"},403);
    const path=new URL(request.url).pathname.replace(/\/+$/,"");
    try {
      const auth=await requireAdmin(request);
      if(request.method==="POST"&&path.endsWith("/jobs")) {
        const body=await request.json(); const sourceUrl=validateProductUrl(clean(body.sourceUrl,2048));
        const id=crypto.randomUUID().replace(/-/g,""); const now=Date.now();
        await env.DB.prepare("INSERT INTO import_jobs (id,source_url,created_by,job_status,product_status,created_at,updated_at) VALUES (?,?,?,'queued','draft',?,?)").bind(id,sourceUrl,auth.uid,now,now).run();
        await env.IMPORT_QUEUE.send({id,sourceUrl,createdBy:auth.uid});
        return json({ok:true,jobId:id},202,origin);
      }
      if(request.method==="GET"&&path.endsWith("/jobs")) {
        const rows=await env.DB.prepare("SELECT * FROM import_jobs WHERE created_by=? ORDER BY created_at DESC LIMIT 30").bind(auth.uid).all();
        return json({ok:true,jobs:rows.results||[]},200,origin);
      }
      const jobMatch=path.match(/\/jobs\/([a-f0-9]{32})$/);
      if(request.method==="GET"&&jobMatch) {
        const row=await env.DB.prepare("SELECT * FROM import_jobs WHERE id=? AND created_by=?").bind(jobMatch[1],auth.uid).first();
        return row?json({ok:true,job:row},200,origin):json({ok:false,error:"Job পাওয়া যায়নি।"},404,origin);
      }
      const draftMatch=path.match(/\/drafts\/([a-f0-9]{32})$/);
      if(draftMatch&&request.method==="GET") {
        const row=await env.DB.prepare("SELECT data_json FROM import_drafts WHERE id=? AND created_by=?").bind(draftMatch[1],auth.uid).first();
        return row?json({ok:true,draft:JSON.parse(row.data_json)},200,origin):json({ok:false,error:"Draft পাওয়া যায়নি।"},404,origin);
      }
      if(draftMatch&&request.method==="PUT") {
        const row=await env.DB.prepare("SELECT data_json FROM import_drafts WHERE id=? AND created_by=?").bind(draftMatch[1],auth.uid).first();
        if(!row)return json({ok:false,error:"Draft পাওয়া যায়নি।"},404,origin);
        const old=JSON.parse(row.data_json), patch=await request.json();
        if(old.productStatus!=="draft"||old.jobStatus!=="needs_review")return json({ok:false,error:"শুধু Review Draft সম্পাদনা করা যাবে।"},409,origin);
        const allowed=["title_en","title_bn","brand","sku","category","barcode","costPrice","mrp","sellingPrice","stock","warranty","compatibleModels","shortDesc_en","shortDesc_bn","specs","imageUrl"];
        for(const key of allowed) if(Object.hasOwn(patch,key)) old[key]=patch[key];
        if(Object.hasOwn(patch,"imageUrl")) old.imageStatus = isCloudinaryUrl(patch.imageUrl) ? "verified" : "missing";
        if(!["Charger","Cable","Cover","Glass","Audio","PowerBank","Other"].includes(old.category))return json({ok:false,error:"Invalid category."},400,origin);
        await env.DB.prepare("UPDATE import_drafts SET data_json=?,updated_at=? WHERE id=?").bind(JSON.stringify(old),Date.now(),draftMatch[1]).run();
        return json({ok:true,draft:old},200,origin);
      }
      if(draftMatch&&request.method==="DELETE") {
        const row=await env.DB.prepare("SELECT data_json FROM import_drafts WHERE id=? AND created_by=?").bind(draftMatch[1],auth.uid).first();
        if(!row)return json({ok:false,error:"Draft পাওয়া যায়নি।"},404,origin);
        const draft=JSON.parse(row.data_json);
        if(draft.productStatus!=="draft"||draft.jobStatus!=="needs_review")return json({ok:false,error:"শুধু unpublished review Draft মুছে ফেলা যাবে।"},409,origin);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM import_drafts WHERE id=? AND created_by=?").bind(draftMatch[1],auth.uid),
          env.DB.prepare("DELETE FROM import_jobs WHERE id=? AND created_by=? AND product_status='draft'").bind(draftMatch[1],auth.uid)
        ]);
        return json({ok:true,deleted:true},200,origin);
      }
      const publishMatch=path.match(/\/drafts\/([a-f0-9]{32})\/publish$/);
      if(publishMatch&&request.method==="POST")return await publishDraft(request,env,auth,publishMatch[1],origin);
      return json({ok:false,error:"Not found"},404,origin);
    } catch(e) { const message=clean(e?.message||"Request failed.",400); const status=message.includes("admin == true")?403:(/Admin sign-in|Firebase ID token|signing key|signature invalid/i.test(message)?401:400); return json({ok:false,error:message},status,origin); }
  },
  async queue(batch,env) { for(const message of batch.messages) { await processJob(message,env); message.ack(); } }
};

export { validateProductUrl, parsePage, readHtmlLimited };
