/**
 * Mobile Support Centre — Telegram notification relay.
 * Configure BOT_TOKEN, CHAT_ID, GEMINI_API_KEY and optional HF_API_KEY / POLLINATIONS_API_KEY as Worker Secrets.
 */
const ALLOWED_ORIGINS = new Set([
  "https://mobile-service-center-admin-panel.vercel.app",
  "https://mrfahim8899.github.io",
]);
const MAX_BODY_BYTES = 50000;
const MAX_ENHANCE_BODY_BYTES = 6500000;
const recentRequests = new Map();

function json(data, status = 200, origin = "") {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return new Response(JSON.stringify(data), { status, headers });
}
function clean(value, max = 250) {
  return String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
}
function money(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0
    ? "৳" + amount.toLocaleString("en-BD", { maximumFractionDigits: 2 })
    : "উল্লেখ নেই";
}
function line(label, value) {
  const text = clean(value, 2000);
  return text ? label + ": " + text : "";
}
const PRODUCT_SPEC_FIELDS = {
  phone: ["Display", "Processor", "RAM & Storage", "Rear Camera", "Front Camera", "Battery & Charging", "OS / Network", "SIM"],
  battery: ["Capacity (mAh)", "Voltage", "Battery Type", "Connector Type", "Compatible Models"],
  display: ["Display Technology", "Quality Grade", "Frame Included", "Compatible Phone Models"],
  parts: ["Part Type", "Quality Grade", "Frame Included", "Compatible Phone Models"],
  charger: ["Output Power", "Output Voltage/Current", "Fast Charging Protocol", "Connector Type", "Cable Length / Capacity", "Safety Protection"],
  audio: ["Driver Size", "Bluetooth Version", "Battery Backup / Playtime", "Charging Port", "Noise Cancellation / Microphone", "Water Resistance"],
  accessory: ["Material", "Protection Level", "Finish / Transparency", "Compatible Models"],
  other: ["Product Type", "Key Features", "Compatibility"]
};

function productFamily(product) {
  const categoryType = [product?.category, product?.type].join(" ").toLowerCase();
  const name = [product?.name, product?.model].join(" ").toLowerCase();
  const label = categoryType + " " + name;
  if (/power bank|battery pack|portable charger/.test(label)) return "charger";
  if (/battery|batt(?:ery)?\b/.test(categoryType)) return "battery";
  if (/smartphone|feature phone|button phone|mobile phone|handset/.test(categoryType)) return "phone";
  if (/battery|batt(?:ery)?\b|ab\d{4,}/.test(name)) return "battery";
  if (/display|lcd|oled|amoled/.test(label)) return "display";
  if (/touch|ribbon|flex|charging port|speaker|microphone|mic\b|camera module|\bic\b|board part|earpiece/.test(label)) return "parts";
  if (/charger|charging adapter|cable/.test(label)) return "charger";
  if (/earbud|tws|headphone|neckband|headset/.test(label)) return "audio";
  if (/cover|case|tempered glass|screen protector|accessor/.test(label)) return "accessory";
  return "other";
}

function isPlaceholder(value) {
  const text = String(value ?? "").trim();
  return !text ||
    /not reliably available|not available|\bn\/?a\b|\bunknown\b|\bunspecified\b|no compatible models/i.test(text) ||
    /^0(?:\.0+)?(?:\s*[a-z%]+)?$/i.test(text);
}

function normalizeCompatibility(raw, family, name, type, specifications) {
  const source = raw?.compatibleModels && typeof raw.compatibleModels === "object" ? raw.compatibleModels : {};
  const fields = { battery: "compatibleBatteryModels", display: "compatibleDisplayModels", parts: "compatiblePartModels", cover: "compatibleCoverModels", glass: "compatibleGlassModels" };
  const result = Object.fromEntries(Object.entries(fields).map(([key, field]) => {
    const values = Array.isArray(source[key]) ? source[key] : [];
    return [field, values.slice(0, 80).map(value => clean(value, 100)).filter(value => value && !isPlaceholder(value))];
  }));
  let target = "";
  let specValue = "";
  if (family === "battery") { target = fields.battery; specValue = specifications["Compatible Models"]; }
  else if (family === "display") { target = fields.display; specValue = specifications["Compatible Phone Models"]; }
  else if (family === "parts") { target = fields.parts; specValue = specifications["Compatible Phone Models"]; }
  else if (family === "accessory" && /tempered glass|screen protector/i.test(name + " " + type)) { target = fields.glass; specValue = specifications["Compatible Models"]; }
  else if (family === "accessory") { target = fields.cover; specValue = specifications["Compatible Models"]; }
  if (target && !result[target].length && specValue && !isPlaceholder(specValue)) {
    result[target] = String(specValue).split(/[,;\n]+/).map(value => clean(value, 100)).filter(Boolean).slice(0, 80);
  }
  return result;
}

function normalizeGroundedProduct(raw, index, categoryPrefix = "") {
  const name = clean(raw?.name, 180);
  const brand = clean(raw?.brand, 80);
  const model = clean(raw?.model, 120);
  const category = clean(raw?.category, 100) || categoryPrefix;
  const type = clean(raw?.type, 100);
  const warranty = clean(raw?.warranty, 160) || "Seller warranty (confirm with supplier)";
  const description = clean(raw?.description, 3000);
  const specifications = raw?.specifications && typeof raw.specifications === "object" && !Array.isArray(raw.specifications)
    ? Object.fromEntries(Object.entries(raw.specifications).slice(0, 35).map(([key, value]) => [clean(key, 80), clean(value, 500)]).filter(([key, value]) => key && value))
    : {};
  const suggestedPriceBDT = Number(raw?.suggestedPriceBDT);
  const originalPriceBDT = raw?.originalPriceBDT == null ? null : Number(raw.originalPriceBDT);
  const priceBasis = clean(raw?.priceBasis, 500);
  const colors = Array.isArray(raw?.colors) ? raw.colors.slice(0, 12).map(value => clean(value, 40)).filter(value => value && !isPlaceholder(value)) : [];
  const family = productFamily({ name, model, category, type });
  const required = PRODUCT_SPEC_FIELDS[family] || PRODUCT_SPEC_FIELDS.other;
  const missing = [];
  if (!name || isPlaceholder(name)) missing.push("Product Name");
  if (!brand || isPlaceholder(brand)) missing.push("Brand");
  if (!model || isPlaceholder(model)) missing.push("Model / SKU");
  if (!category || isPlaceholder(category)) missing.push("Category");
  if (!type || isPlaceholder(type)) missing.push("Type / Sub-category");
  if (isPlaceholder(warranty)) missing.push("Warranty terms");
  const sentenceCount = (description.match(/[.!?](?:\s|$)/g) || []).length;
  if (!description || isPlaceholder(description) || sentenceCount < 3 || sentenceCount > 4) missing.push("3–4 sentence English description");
  for (const key of required) {
    const value = specifications[key];
    if (!value || isPlaceholder(value)) {
      missing.push("Specification: " + key);
      continue;
    }
    if (family === "battery" && ["Capacity (mAh)", "Voltage"].includes(key)) {
      const numeric = Number(String(value).match(/\d+(?:\.\d+)?/)?.[0]);
      if (!Number.isFinite(numeric) || numeric <= 0) missing.push("Positive numeric " + key);
    }
  }
  for (const [key, value] of Object.entries(specifications)) {
    if (isPlaceholder(value)) missing.push("Verified value for " + key);
  }
  if (!Number.isFinite(suggestedPriceBDT) || suggestedPriceBDT <= 0) missing.push("Bangladesh market price (BDT)");
  if (!priceBasis || isPlaceholder(priceBasis)) missing.push("Bangladesh market price source/basis");
  if (originalPriceBDT !== null && (!Number.isFinite(originalPriceBDT) || originalPriceBDT <= suggestedPriceBDT)) {
    throw new Error("AI product " + (index + 1) + " returned an invalid MRP price.");
  }
  if (missing.length) throw new Error("Google Search could not verify complete details for product " + (index + 1) + " (" + (name || model || "unnamed") + "). Missing: " + missing.join(", ") + ". Refine the model name or verify supplier details; no placeholder data was saved.");
  if (/[\u0980-\u09FF]/.test(description) || Object.entries(specifications).some(([key, value]) => /[\u0980-\u09FF]/.test(key + value))) {
    throw new Error("AI product " + (index + 1) + " returned non-English description/specifications. Retry the search.");
  }
  return {
    name, brand, model, warranty, category, type,
    badge: isPlaceholder(raw?.badge) ? "" : clean(raw?.badge, 40),
    colors,
    description,
    specifications,
    suggestedPriceBDT,
    ...(originalPriceBDT !== null ? { originalPriceBDT } : {}),
    compatibility: normalizeCompatibility(raw, family, name, type, specifications),
    priceBasis
  };
}

async function requestGroundedGemini(env, prompt, maxOutputTokens, origin) {
  if (!env.GEMINI_API_KEY) return { error: json({ ok: false, error: "AI service is not configured. Add GEMINI_API_KEY as a Worker secret." }, 503, origin) };
  const requestBody = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    tools: [{ googleSearch: {} }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.15, maxOutputTokens }
  });
  const models = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  let response;
  for (const model of models) {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: requestBody
    });
    if (![404, 429, 503].includes(response.status)) break;
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = clean(result?.error?.message, 300);
    return { error: json({ ok: false, error: message || "Gemini Google Search request failed." }, 502, origin) };
  }
  const candidate = result?.candidates?.[0];
  const grounding = candidate?.groundingMetadata || {};
  const sources = (grounding.groundingChunks || [])
    .map(chunk => chunk?.web)
    .filter(web => web?.uri && /^https?:\/\//i.test(web.uri))
    .map(web => ({ title: clean(web.title || web.domain || web.uri, 180), url: web.uri }))
    .filter((source, index, all) => all.findIndex(item => item.url === source.url) === index)
    .slice(0, 12);
  const searchQueries = Array.isArray(grounding.webSearchQueries) ? grounding.webSearchQueries.map(query => clean(query, 240)).filter(Boolean) : [];
  if (!sources.length || !searchQueries.length) {
    return { error: json({ ok: false, error: "Gemini did not return Google Search grounding evidence. No unverified product data was accepted." }, 502, origin) };
  }
  const output = candidate?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!output) return { error: json({ ok: false, error: "Gemini returned an empty grounded product response." }, 502, origin) };
  try {
    return {
      data: JSON.parse(output),
      sources,
      searchQueries,
      searchSuggestions: clean(grounding.searchEntryPoint?.renderedContent || "", 12000)
    };
  } catch {
    return { error: json({ ok: false, error: "Gemini returned invalid JSON for grounded product data." }, 502, origin) };
  }
}

async function generateProductDetails(env, modelName, origin) {
  const prompt = [
    "You are a live web-research product catalog specialist for a Bangladesh mobile repair and accessories retailer.",
    "MANDATORY: use Google Search for this exact product before answering. Search the exact model/part code, manufacturer documents, trusted repair-part catalogs, and current Bangladesh retailer/marketplace listings. Do not answer from memory alone.",
    "Return exactly one JSON object with keys: name, brand, model, warranty, category, type, badge, colors, description, specifications, suggestedPriceBDT, originalPriceBDT, priceBasis, compatibleModels.",
    "Identify the precise product family automatically. Preserve the supplied model/SKU exactly. Do not confuse a battery/part code with a phone model. Brand must be the verified maker or 'Unbranded' only when the item is genuinely generic.",
    "For warranty, use a manufacturer-published warranty only when a source confirms it; otherwise use 'Seller warranty (confirm with supplier)' without inventing a duration. Include documented/common colors only; use [] when the product has no color variants.",
    "specifications must be a JSON object with English Key: Value entries and the category's complete fields:",
    "Smartphone / Feature Phone: Display, Processor, RAM & Storage, Rear Camera, Front Camera, Battery & Charging, OS / Network, SIM.",
    "Battery: Capacity (mAh), Voltage, Battery Type, Connector Type, Compatible Models. Search the exact battery code and verify compatible device models from manufacturer or repair-part sources.",
    "Display / LCD / Touch / Parts: Display Technology where applicable, Part Type, Quality Grade, Frame Included, Compatible Phone Models. Do not label Original / Service Pack / OEM unless the source confirms it.",
    "Charger / Cable / Power Bank: Output Power, Output Voltage/Current, Fast Charging Protocol, Connector Type, Cable Length / Capacity, Safety Protection.",
    "Headphone / Earbuds / Neckband: Driver Size, Bluetooth Version, Battery Backup / Playtime, Charging Port, Noise Cancellation / Microphone, Water Resistance.",
    "Cover / Tempered Glass / Accessories: Material, Protection Level, Finish / Transparency, Compatible Models.",
    "For other products, use meaningful model-specific technical attributes. Do not omit a category-required field; search for it. If credible sources cannot establish a required field or Bangladesh price, do not guess and do not return a placeholder: return an error by leaving that field absent so validation rejects the result.",
    "suggestedPriceBDT must be a positive numeric approximate current retail price in Bangladesh Taka based on current Bangladesh listings. originalPriceBDT is optional and must be higher than suggestedPriceBDT only when a source lists a real MRP. priceBasis must briefly describe the Bangladesh listings/range used.",
    "compatibleModels must be an object with arrays for battery, display, parts, cover, glass. Fill only the array applicable to this product with models verified for the exact SKU; do not infer compatibility from similar codes.",
    "Write a unique 3–4 sentence professional commercial English description based on verified product features, quality and practical benefits. Do not repeat boilerplate or invent claims. All description and specification text must be English only.",
    "Never output 'Not reliably available', 'N/A', 'Not available', 'Unknown' or zero as a substitute for missing technical data or price. Missing evidence means reject the result, not fabricate it. Return JSON only, no markdown or extra commentary.",
    "Product name/model supplied by admin: " + modelName
  ].join("\\n");
  try {
    const grounded = await requestGroundedGemini(env, prompt, 2400, origin);
    if (grounded.error) return grounded.error;
    const product = normalizeGroundedProduct(grounded.data, 1);
    return json({
      ok: true,
      product,
      sources: grounded.sources,
      searchQueries: grounded.searchQueries,
      searchSuggestions: grounded.searchSuggestions
    }, 200, origin);
  } catch (error) {
    return json({ ok: false, error: clean(error?.message, 500) || "Grounded AI product research failed." }, 502, origin);
  }
}



function corsHeaders(origin, methods = "GET, POST, OPTIONS") {
  const headers = new Headers({ "Access-Control-Allow-Methods": methods, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin" });
  if (ALLOWED_ORIGINS.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}
function isPublicHttpUrl(value) {
  let url; try { url = new URL(value); } catch { return false; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "0.0.0.0" || host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return false;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) { const [a,b] = ipv4.slice(1).map(Number); if (ipv4.slice(1).some(part => Number(part) > 255) || a === 10 || a === 127 || a === 0 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a >= 224) return false; }
  return true;
}
async function fetchPublicImageUrl(inputUrl) {
  let target = new URL(inputUrl);
  for (let redirects = 0; redirects <= 4; redirects++) {
    if (!isPublicHttpUrl(target.href)) throw new Error("Private or unsupported URL blocked");
    const response = await fetch(target.href, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; MSCImageProxy/1.0)", "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" } });
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get("Location"); if (!location || redirects === 4) throw new Error("Too many redirects");
      target = new URL(location, target); continue;
    }
    if (!response.ok) throw new Error("Source returned HTTP " + response.status);
    const type = (response.headers.get("Content-Type") || "").split(";")[0].toLowerCase();
    if (type.startsWith("image/")) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("Image is empty or exceeds 8 MB");
      return { bytes, mimeType: type };
    }
    if (!type.includes("html")) throw new Error("URL did not return an image or HTML page");
    const html = await response.text();
    const tags = html.match(/<meta\b[^>]*(?:property|name)\s*=\s*["'](?:og:image|twitter:image)["'][^>]*>/gi) || [];
    let imageUrl = "";
    for (const tag of tags) {
      const content = tag.match(/content\s*=\s*["']([^"']+)["']/i) || tag.match(/content\s*=\s*([^\s>]+)/i);
      if (content?.[1]) { imageUrl = new URL(content[1].replace(/&amp;/g, "&"), target).href; break; }
    }
    if (!imageUrl) throw new Error("Webpage has no og:image or twitter:image metadata");
    target = new URL(imageUrl);
  }
  throw new Error("Unable to resolve image URL");
}
async function searchPublicProductImage(productName, angle, offset, origin) {
  const query = clean(productName, 120) + " official product photo " + clean(angle, 80);
  const searchUrl = new URL("https://www.bing.com/images/search");
  searchUrl.search = new URLSearchParams({ q: query, form: "HDRSC2", first: "1" }).toString();
  const response = await fetch(searchUrl.href, { headers: { "Accept": "text/html,application/xhtml+xml", "User-Agent": "Mozilla/5.0 (compatible; MSCProductImageSearch/1.0)" } });
  if (!response.ok) throw new Error("Bing image search HTTP " + response.status);
  const html = await response.text();
  const matches = [...html.matchAll(/"murl"\s*:\s*"((?:\\.|[^"\\])+)"/g)];
  const candidates = [], seen = new Set();
  for (const match of matches) {
    let imageUrl = "";
    try { imageUrl = JSON.parse('"'+match[1]+'"'); } catch { continue; }
    imageUrl = imageUrl.replace(/\\u0026/gi, "&").replace(/&amp;/g, "&");
    if (!isPublicHttpUrl(imageUrl) || seen.has(imageUrl)) continue;
    seen.add(imageUrl); candidates.push(imageUrl);
    if (candidates.length >= 36) break;
  }
  if (!candidates.length) throw new Error("Bing returned no direct product image results");
  const start = Math.max(0, Number(offset) || 0) % candidates.length;
  const ordered = candidates.slice(start).concat(candidates.slice(0, start));
  for (const imageUrl of ordered) {
    try {
      const image = await fetchPublicImageUrl(imageUrl);
      if (image.mimeType.startsWith("image/") && image.bytes.length >= 4000)
        return providerImage(image.bytes, image.mimeType, "Bing Public Image Search", origin);
    } catch {}
  }
  throw new Error("Bing results did not contain a fetchable image");
}

function providerJson(data, status, origin, provider) {
  const response = json(data, status, origin);
  const headers = new Headers(response.headers);
  headers.set("X-AI-Provider", provider);
  headers.set("Access-Control-Expose-Headers", "X-AI-Provider");
  return new Response(response.body, { status: response.status, headers });
}
function providerImage(bytes, mimeType, provider, origin) {
  const headers = new Headers({
    "Content-Type": mimeType || "image/png",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-AI-Provider": provider,
    "Access-Control-Expose-Headers": "X-AI-Provider",
    "Vary": "Origin"
  });
  if (ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  return new Response(bytes, { status: 200, headers });
}
function bytesToBase64(bytes) { let binary = ""; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }
function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function geminiImage(env, prompt, imageBase64 = "", mimeType = "image/jpeg") {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
  const models = ["gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"];
  let lastError = "Gemini image generation failed.";
  for (const model of models) {
    try {
      const parts = imageBase64
        ? [{ text: prompt }, { inlineData: { mimeType, data: imageBase64 } }]
        : [{ text: prompt }];
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: imageBase64 ? 0.25 : 0.65 }
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        lastError = clean(result?.error?.message, 240) || "Gemini returned HTTP " + response.status;
        continue;
      }
      const imagePart = (result?.candidates?.[0]?.content?.parts || []).find(part => part?.inlineData?.data && /^image\//.test(part.inlineData.mimeType || ""));
      if (imagePart) return { bytes: base64ToBytes(imagePart.inlineData.data), mimeType: imagePart.inlineData.mimeType || "image/png", model };
      lastError = clean((result?.candidates?.[0]?.content?.parts || []).find(part => part?.text)?.text, 240) || "Gemini did not return an image.";
    } catch (error) { lastError = clean(error?.message, 240) || "Gemini image service unavailable."; }
  }
  throw new Error(lastError);
}
async function huggingFaceImage(env, prompt, options = {}) {
  if (!env.HF_API_KEY) throw new Error("HF_API_KEY is not configured");
  const models = options.imageBase64
    ? ["Qwen/Qwen-Image-Edit", "black-forest-labs/FLUX.2-dev"]
    : ["black-forest-labs/FLUX.1-schnell", "stabilityai/stable-diffusion-xl-base-1.0"];
  let lastError = "Hugging Face image inference failed.";
  for (const model of models) {
    try {
      const body = options.imageBase64
        ? { inputs: options.imageBase64, parameters: { prompt, negative_prompt: "changed product, altered logo, extra products, text, watermark, blurry, distorted geometry", guidance_scale: 5, num_inference_steps: 8 } }
        : { inputs: prompt, parameters: { negative_prompt: "text, watermark, blurry, low resolution, extra products", width: 1024, height: 1024, num_inference_steps: 4 } };
      const response = await fetch("https://router.huggingface.co/hf-inference/models/" + model, {
        method: "POST",
        headers: { "Authorization": "Bearer " + env.HF_API_KEY, "Content-Type": "application/json", "Accept": "image/png" },
        body: JSON.stringify(body)
      });
      const contentType = response.headers.get("Content-Type") || "";
      if (!response.ok || !contentType.startsWith("image/")) {
        const errorText = await response.text();
        lastError = clean(errorText, 220) || "Hugging Face " + model + " returned HTTP " + response.status;
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length) return { bytes, mimeType: contentType.split(";")[0], model };
      lastError = "Hugging Face returned an empty image.";
    } catch (error) { lastError = clean(error?.message, 220) || "Hugging Face inference unavailable."; }
  }
  throw new Error(lastError);
}

async function pollinationsEditedImage(env, prompt, imageBytes, mimeType) {
  const form = new FormData();
  form.append("image", new Blob([imageBytes], { type: mimeType }), "product-source." + (mimeType.split("/")[1] || "jpg"));
  form.append("prompt", prompt);
  form.append("model", "google/gemini-2.5-flash-image");
  form.append("response_format", "b64_json");
  const headers = {};
  if (env.POLLINATIONS_API_KEY) headers.Authorization = "Bearer " + env.POLLINATIONS_API_KEY;
  const response = await fetch("https://gen.pollinations.ai/v1/images/edits", { method: "POST", headers, body: form });
  if (!response.ok) throw new Error("Pollinations image-edit returned HTTP " + response.status);
  const type = response.headers.get("Content-Type") || "";
  if (type.startsWith("image/")) return { bytes: new Uint8Array(await response.arrayBuffer()), mimeType: type.split(";")[0] };
  const result = await response.json();
  const encoded = result?.data?.[0]?.b64_json || result?.imageBase64;
  if (encoded) return { bytes: base64ToBytes(encoded), mimeType: "image/png" };
  const url = result?.data?.[0]?.url || result?.url;
  if (url) {
    const imageResponse = await fetch(url);
    const imageType = (imageResponse.headers.get("Content-Type") || "").split(";")[0];
    if (imageResponse.ok && imageType.startsWith("image/")) return { bytes: new Uint8Array(await imageResponse.arrayBuffer()), mimeType: imageType };
  }
  throw new Error("Pollinations did not return an edited image.");
}
async function generateProductImage(productName, angle, offset, origin) {
  try { return await searchPublicProductImage(productName, angle, offset, origin); }
  catch (error) { return json({ ok:false, error:"Bing Public Image Search থেকে প্রাসঙ্গিক ছবি পাওয়া যায়নি। " + clean(error?.message,180) },404,origin); }
}

async function enhanceProductPhoto(env, data, origin) {
  const imageBase64 = String(data?.imageBase64 || "");
  const mimeType = clean(data?.mimeType, 40).toLowerCase();
  if (!/^image\/(jpeg|png|webp)$/.test(mimeType) || imageBase64.length < 1000 || imageBase64.length > 5800000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
    return json({ ok: false, error: "একটি বৈধ JPEG, PNG বা WebP ছবি দিন (সর্বোচ্চ ৫ MB)।" }, 400, origin);
  }
  const imageBytes = base64ToBytes(imageBase64);
  const productName = clean(data?.productName, 140) || "the exact product shown in the input photo";
  const prompt = [
    "Edit the supplied product photograph into premium commercial studio product photography.",
    "CRITICAL PRODUCT PRESERVATION: preserve the exact same physical product from the input image. Do not redesign, replace, add, remove, reshape, recolor, relabel, or alter any product feature, logo, brand mark, ports, buttons, camera lenses, texture, proportions, packaging, text, or accessories. Keep product identity faithful to the source photo.",
    "Remove only the cluttered background and replace it with the requested premium studio setting. Entire product visible, sharp, photorealistic, centered. No text, watermark, props, or extra products.",
    "Studio preset: " + ({ cleanWhite:"Clean White Studio, pure white seamless background, balanced softbox lighting", darkLuxury:"Dark Luxury Studio, deep charcoal background, refined warm rim lighting", softShadow:"Soft Shadow Studio, pale neutral background and realistic soft grounded shadow", cinematicGlow:"Cinematic Glow, subtle dramatic gradient background and controlled cinematic edge glow" }[clean(data?.preset,40)] || "Clean White Studio"),
    "User style instruction (apply only to lighting/background; never override product preservation): " + clean(data?.customPrompt,500),
    "Product context only: " + productName
  ].join(" ");
  const failures = [];
  try {
    const image = await geminiImage(env, prompt, imageBase64, mimeType);
    return providerJson({ ok: true, imageBase64: bytesToBase64(image.bytes), mimeType: image.mimeType, provider: "Google Gemini (" + image.model + ")" , sourceImageUsed: true }, 200, origin, "Google Gemini");
  } catch (error) { failures.push("Gemini: " + clean(error.message, 140)); }
  try {
    const image = await huggingFaceImage(env, prompt, { imageBase64, mimeType });
    return providerJson({ ok: true, imageBase64: bytesToBase64(image.bytes), mimeType: image.mimeType, provider: "Hugging Face (" + image.model + ")" , sourceImageUsed: true }, 200, origin, "Hugging Face");
  } catch (error) { failures.push("Hugging Face: " + clean(error.message, 140)); }
  try {
    const image = await pollinationsEditedImage(env, prompt, imageBytes, mimeType);
    return providerJson({ ok: true, imageBase64: bytesToBase64(image.bytes), mimeType: image.mimeType, provider: "Pollinations Image Edit" , sourceImageUsed: true }, 200, origin, "Pollinations");
  } catch (error) { failures.push("Pollinations: " + clean(error.message, 140)); }
  return json({ ok: false, error: "আসল ছবি সম্পাদনার সব AI provider ব্যর্থ হয়েছে। " + failures.join(" | ") + (env.POLLINATIONS_API_KEY ? "" : " Pollinations image-edit API-এর জন্য ঐচ্ছিক POLLINATIONS_API_KEY প্রয়োজন হতে পারে।") }, 502, origin);
}


async function generateBulkProductDetails(env, data, origin) {
  const source = String(data?.text || "").trim().slice(0, 20000);
  if (source.length < 3) return json({ ok: false, error: "Paste a product/model list first." }, 400, origin);
  const categoryPrefix = clean(data?.categoryPrefix, 100);
  const defaultPrice = Number(data?.defaultPrice);
  const defaultStock = Number(data?.defaultStock);
  if (!Number.isFinite(defaultPrice) || defaultPrice < 0 || !Number.isSafeInteger(defaultStock) || defaultStock < 0) {
    return json({ ok: false, error: "Default price or stock is invalid." }, 400, origin);
  }
  const prompt = [
    "You are a live web-research product catalog specialist for a Bangladesh mobile repair and accessories retailer.",
    "MANDATORY: use Google Search to research the exact model/part code for every distinct product in the input. Search manufacturer documents, trusted repair-part catalogs and current Bangladesh retailer/marketplace listings. Do not rely on memory alone.",
    "Parse every distinct model from prose, comma-separated codes, bullets, numbered lines and mixed-language headings. Do not merge codes or invent variants. Return exactly one JSON object {products:[...]} with one product object per distinct input model, up to 25.",
    "Every product object must contain name, brand, model, warranty, category, type, colors, description, specifications, badge, suggestedPriceBDT, originalPriceBDT, priceBasis and compatibleModels.",
    "Auto-detect each product family independently. Smartphone/Feature Phone fields: Display, Processor, RAM & Storage, Rear Camera, Front Camera, Battery & Charging, OS / Network, SIM.",
    "Battery fields: Capacity (mAh), Voltage, Battery Type, Connector Type, Compatible Models. Verify compatibility for the exact battery code.",
    "Display/LCD/Touch/Parts fields: Display Technology where applicable, Part Type, Quality Grade, Frame Included, Compatible Phone Models. Only assert Original / Service Pack / OEM if sourced.",
    "Charger/Cable/Power Bank fields: Output Power, Output Voltage/Current, Fast Charging Protocol, Connector Type, Cable Length / Capacity, Safety Protection.",
    "Audio fields: Driver Size, Bluetooth Version, Battery Backup / Playtime, Charging Port, Noise Cancellation / Microphone, Water Resistance.",
    "Cover/Tempered Glass/Accessories fields: Material, Protection Level, Finish / Transparency, Compatible Models. Other categories require meaningful family-specific technical attributes.",
    "All specifications must be English Key: Value pairs in a JSON object. Each required field must be researched. If credible sources cannot establish a required field or Bangladesh market price, leave it absent so validation rejects the batch; never invent data or use placeholders.",
    "suggestedPriceBDT must be a positive numeric approximate current Bangladesh retail price. originalPriceBDT is optional and only for a sourced MRP higher than suggestedPriceBDT. priceBasis must explain the Bangladesh listing evidence.",
    "compatibleModels must be an object with arrays battery, display, parts, cover, glass. Fill only verified exact-model compatibility.",
    "Warranty must be manufacturer-confirmed or 'Seller warranty (confirm with supplier)' without invented duration. Colors must be documented/common for that exact item, otherwise [].",
    "Write a unique 3–4 sentence professional commercial English description for each item, with verified differentiators and practical benefits. Do not reuse generic boilerplate. Description and specification keys/values must be English only.",
    "Never output 'Not reliably available', 'N/A', 'Not available', 'Unknown' or zero for missing technical data or price. Reject incomplete data rather than fabricate. Return valid JSON only, no markdown, citations or commentary.",
    "Category / Prefix is only a hint, not an override of auto-detected family: " + categoryPrefix,
    "Admin default price (if positive, admin may override the AI suggestion in the editable preview): " + defaultPrice,
    "Product list:\\n" + source
  ].join("\\n");
  try {
    const grounded = await requestGroundedGemini(env, prompt, 8500, origin);
    if (grounded.error) return grounded.error;
    if (!Array.isArray(grounded.data?.products) || !grounded.data.products.length) {
      return json({ ok: false, error: "Google Search could not identify any products in the supplied list." }, 502, origin);
    }
    if (grounded.data.products.length > 25) return json({ ok: false, error: "The AI returned more than 25 products. Split the list and retry." }, 502, origin);
    const products = grounded.data.products.map((raw, index) => normalizeGroundedProduct(raw, index + 1, categoryPrefix));
    const descriptions = new Set();
    for (const product of products) {
      const key = product.description.toLowerCase().replace(/\s+/g, " ").trim();
      if (descriptions.has(key)) throw new Error("Bulk AI reused an identical description. Retry to generate unique product descriptions.");
      descriptions.add(key);
    }
    return json({
      ok: true,
      products,
      sources: grounded.sources,
      searchQueries: grounded.searchQueries,
      searchSuggestions: grounded.searchSuggestions
    }, 200, origin);
  } catch (error) {
    return json({ ok: false, error: clean(error?.message, 600) || "Grounded bulk AI product research failed." }, 502, origin);
  }
}

function formatMessage(data) {
  const repair = data.type === "repair";
  const rows = [
    repair ? "🔧 নতুন রিপেয়ার বুকিং" : "🛒 নতুন অর্ডার",
    line("Booking/Order ID", data.orderId),
    line("কাস্টমারের নাম", data.customerName),
    line("ফোন", data.phone),
    line("ঠিকানা", data.address),
  ];
  if (repair) {
    rows.push(line("মোবাইল", data.product), line("সমস্যা", data.problem));
    rows.push(line("সমস্যার ধরন", data.repairCategory), line("সার্ভিস", data.serviceMode));
    rows.push(line("পছন্দের তারিখ", data.preferredDate), line("সময়", data.preferredTime));
    rows.push("আনুমানিক খরচ: " + money(data.total));
  } else {
    const items = Array.isArray(data.items) ? data.items.slice(0, 20).map(item => {
      const name = clean(item?.name, 100) || "পণ্য";
      const quantity = Math.max(1, Math.min(99, Number(item?.quantity) || 1));
      return "• " + name + " × " + quantity;
    }) : [];
    rows.push(line("পণ্য", items.join("\n")), "মোট: " + money(data.total), line("পেমেন্ট", data.paymentMethod));
  }
  return rows.filter(Boolean).join("\n");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
      }});
    }
    // Browser requests must come from configured storefront/admin origins.
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
    const requestUrl = new URL(request.url);
    const routePath = requestUrl.pathname.replace(/\/+$/, "");
    if (request.method === "GET" && routePath.endsWith("/proxy-image")) {
      const sourceUrl = requestUrl.searchParams.get("url") || "";
      if (!sourceUrl || sourceUrl.length > 2048 || !isPublicHttpUrl(sourceUrl)) return json({ ok:false, error:"A valid public HTTP(S) image or webpage URL is required." }, 400, origin);
      try { const image = await fetchPublicImageUrl(sourceUrl); const headers = corsHeaders(origin); headers.set("Content-Type", image.mimeType); headers.set("Cache-Control", "public, max-age=300"); headers.set("X-Content-Type-Options", "nosniff"); return new Response(image.bytes, { status:200, headers }); }
      catch (error) { return json({ ok:false, error:clean(error.message, 180) || "Image proxy failed." }, 502, origin); }
    }
    if (request.method === "GET" && routePath.endsWith("/ai-product-image")) {
      const productName = clean(requestUrl.searchParams.get("name"), 120);
      const angle = clean(requestUrl.searchParams.get("angle"), 80);
      const allowedAngles = new Set(["front three-quarter hero angle","rear three-quarter angle","clean side profile angle","premium top-down detail angle"]);
      if (productName.length < 2 || !allowedAngles.has(angle)) return new Response("Invalid image request", { status: 400 });
      return generateProductImage(productName, angle, [...allowedAngles].indexOf(angle) * 4, origin);
    }
    if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405, origin);
    // Browser requests must use an approved Origin. Native Android requests normally
    // omit Origin entirely, so allow that case without adding permissive CORS headers.
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
    const pathname = new URL(request.url).pathname.replace(/\/+$/, "");
    const isEnhanceRoute = pathname.endsWith("/ai-enhance-photo");
    const maxBodyBytes = isEnhanceRoute ? MAX_ENHANCE_BODY_BYTES : MAX_BODY_BYTES;
    const size = Number(request.headers.get("Content-Length") || 0);
    if (size > maxBodyBytes) return json({ ok: false, error: "Request too large" }, 413, origin);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const previous = recentRequests.get(ip) || 0;
    if (now - previous < 1500) return json({ ok: false, error: "Please wait before retrying" }, 429, origin);
    recentRequests.set(ip, now);
    if (recentRequests.size > 500) {
      for (const [key, stamp] of recentRequests) if (now - stamp > 60000) recentRequests.delete(key);
    }

    let data;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > maxBodyBytes) return json({ ok: false, error: "Request too large" }, 413, origin);
      data = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "Invalid JSON" }, 400, origin);
    }
    if (pathname.endsWith("/ai-enhance-photo")) return enhanceProductPhoto(env, data, origin);
    if (pathname.endsWith("/ai-bulk-products")) return generateBulkProductDetails(env, data, origin);
    if (pathname.endsWith("/ai-product")) {
      const modelName = clean(data?.modelName, 120);
      if (!modelName || modelName.length < 2) return json({ ok: false, error: "একটি সঠিক Product Model Name দিন।" }, 400, origin);
      return generateProductDetails(env, modelName, origin);
    }
    if (!env.BOT_TOKEN || !env.CHAT_ID) return json({ ok: false, error: "Worker secrets are not configured" }, 503, origin);
    if (!data || !["order", "repair"].includes(data.type)) return json({ ok: false, error: "Invalid notification type" }, 400, origin);
    if (["orderId", "customerName", "phone", "address"].some(key => !clean(data[key]))) {
      return json({ ok: false, error: "Required customer fields are missing" }, 400, origin);
    }
    if (data.type === "order" && (!Array.isArray(data.items) || !data.items.length)) {
      return json({ ok: false, error: "Order items are missing" }, 400, origin);
    }
    if (data.type === "repair" && (!clean(data.product) || !clean(data.problem))) {
      return json({ ok: false, error: "Repair details are missing" }, 400, origin);
    }

    const message = formatMessage(data);
    if (message.length > 3900) return json({ ok: false, error: "Notification is too long" }, 400, origin);
    try {
      const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.CHAT_ID, text: message, disable_web_page_preview: true }),
      });
      const result = await response.json();
      if (!response.ok || result?.ok !== true) return json({ ok: false, error: "Telegram delivery failed" }, 502, origin);
      return json({ ok: true }, 200, origin);
    } catch {
      return json({ ok: false, error: "Telegram service unavailable" }, 502, origin);
    }
  },
};
