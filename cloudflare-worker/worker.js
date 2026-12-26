/**
 * Mobile Support Centre — Telegram notification relay.
 * Configure BOT_TOKEN, CHAT_ID, EXA_API_KEY and GROQ_API_KEY as Worker Secrets.
 */
const ALLOWED_ORIGINS = new Set([
  "https://mobile-service-center-admin-panel.vercel.app",
  "https://mrfahim8899.github.io",
]);
const MAX_BODY_BYTES = 50000;
const FIREBASE_PROJECT_ID = "gen-lang-client-0403862543";
let firebaseJwksCache = null;
let firebaseJwksExpiresAt = 0;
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
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return new Response(JSON.stringify(data), { status, headers });
}
function b64url(value) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), char => char.charCodeAt(0));
}
async function firebaseSigningKeys() {
  if (firebaseJwksCache && Date.now() < firebaseJwksExpiresAt) return firebaseJwksCache;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new Error("Firebase signing keys unavailable");
  firebaseJwksCache = await response.json();
  firebaseJwksExpiresAt = Date.now() + 30 * 60 * 1000;
  return firebaseJwksCache;
}
async function requireAdmin(request) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
  if (!token || token.length > 10000) throw new Error("Admin sign-in required.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Firebase ID token.");
  const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  if (header.alg !== "RS256" || !header.kid || claims.aud !== FIREBASE_PROJECT_ID ||
      claims.iss !== "https://securetoken.google.com/" + FIREBASE_PROJECT_ID ||
      !claims.sub || claims.sub.length > 128 || !Number.isFinite(claims.exp) ||
      !Number.isFinite(claims.iat) || claims.exp * 1000 <= Date.now() ||
      claims.iat * 1000 > Date.now() + 60000 || claims.admin !== true) {
    throw new Error("এই অ্যাকাউন্টে admin == true অনুমতি নেই।");
  }
  const key = (await firebaseSigningKeys()).keys.find(item => item.kid === header.kid);
  if (!key) throw new Error("Firebase signing key not found.");
  const cryptoKey = await crypto.subtle.importKey("jwk", key, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, b64url(parts[2]), signed)) throw new Error("Firebase ID token signature invalid.");
  return { uid: claims.sub, token };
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

function normalizeGroundedProduct(raw, index, categoryPrefix = "", defaultPrice = 0, validationMode = "strict") {
  const flexible = validationMode === "flexible";
  const name = clean(raw?.name, 180);
  const brand = clean(raw?.brand, 80);
  const model = clean(raw?.model, 120);
  const category = clean(raw?.category, 100) || categoryPrefix;
  const type = clean(raw?.type, 100);
  const rawWarranty = clean(raw?.warranty, 160);
  const warranty = flexible && (!rawWarranty || /seller warranty\s*\(confirm with supplier\)/i.test(rawWarranty))
    ? "" : rawWarranty || "Seller warranty (confirm with supplier)";
  const description = clean(raw?.description, 3000);
  const rawSpecifications = raw?.specifications && typeof raw.specifications === "object" && !Array.isArray(raw.specifications)
    ? raw.specifications : {};
  const specifications = Object.fromEntries(Object.entries(rawSpecifications).slice(0, 35)
    .map(([key, value]) => [clean(key, 80), clean(value, 500)])
    .filter(([key, value]) => key && value && (!flexible || !isPlaceholder(value))));
  const rawSuggestedPrice = raw?.suggestedPriceBDT == null || raw?.suggestedPriceBDT === "" ? NaN : Number(raw.suggestedPriceBDT);
  const useDefaultPrice = (!Number.isFinite(rawSuggestedPrice) || rawSuggestedPrice <= 0) && Number(defaultPrice) > 0;
  const suggestedPriceBDT = useDefaultPrice ? Number(defaultPrice) : rawSuggestedPrice;
  const rawOriginalPrice = raw?.originalPriceBDT == null || raw?.originalPriceBDT === "" ? null : Number(raw.originalPriceBDT);
  const invalidOriginalPrice = rawOriginalPrice !== null &&
    (!Number.isFinite(rawOriginalPrice) || !Number.isFinite(suggestedPriceBDT) || rawOriginalPrice <= suggestedPriceBDT);
  const originalPriceBDT = flexible && invalidOriginalPrice ? null : rawOriginalPrice;
  const priceBasis = useDefaultPrice ? "Admin-provided default price; not independently verified by live search." : clean(raw?.priceBasis, 500);
  const colors = Array.isArray(raw?.colors) ? raw.colors.slice(0, 12).map(value => clean(value, 40)).filter(value => value && !isPlaceholder(value)) : [];
  const family = productFamily({ name, model, category, type });
  const required = PRODUCT_SPEC_FIELDS[family] || PRODUCT_SPEC_FIELDS.other;
  const missing = [];
  if (!name || isPlaceholder(name)) missing.push("Product Name");
  if (!flexible && (!brand || isPlaceholder(brand))) missing.push("Brand");
  if (!model || isPlaceholder(model)) missing.push("Model / SKU");
  if (!category || isPlaceholder(category)) missing.push("Category");
  if (!flexible && (!type || isPlaceholder(type))) missing.push("Type / Sub-category");
  if (!flexible && isPlaceholder(warranty)) missing.push("Warranty terms");
  const sentenceCount = (description.match(/[.!?](?:\s|$)/g) || []).length;
  if (!flexible && (!description || isPlaceholder(description) || sentenceCount < 3 || sentenceCount > 4)) missing.push("3–4 sentence English description");
  if (!flexible) {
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
  }
  if (!flexible && invalidOriginalPrice) {
    throw new Error("AI product " + (index + 1) + " returned an invalid MRP price.");
  }
  if (missing.length) throw new Error("Exa Live Search could not verify complete details for product " + (index + 1) + " (" + (name || model || "unnamed") + "). Missing: " + missing.join(", ") + ". Refine the model name or verify supplier details; no placeholder data was saved.");
  if (/[\u0980-\u09FF]/.test(description) || Object.entries(specifications).some(([key, value]) => /[\u0980-\u09FF]/.test(key + value))) {
    throw new Error("AI product " + (index + 1) + " returned non-English description/specifications. Retry the search.");
  }
  return {
    name, brand, model, warranty, category, type,
    badge: isPlaceholder(raw?.badge) ? "" : clean(raw?.badge, 40),
    colors,
    description,
    specifications,
    suggestedPriceBDT: Number.isFinite(suggestedPriceBDT) && suggestedPriceBDT > 0 ? suggestedPriceBDT : null,
    ...(originalPriceBDT !== null && Number.isFinite(originalPriceBDT) && originalPriceBDT > 0 ? { originalPriceBDT } : {}),
    compatibility: normalizeCompatibility(raw, family, name, type, specifications),
    priceBasis
  };
}

async function requestGroundedResearch(env, prompt, maxOutputTokens, origin, researchOptions = {}) {
  if (!env.EXA_API_KEY) return { error: json({ ok: false, error: "Live search is not configured. Add EXA_API_KEY as a Worker secret." }, 503, origin) };
  if (!env.GROQ_API_KEY) return { error: json({ ok: false, error: "Free AI is not configured. Add GROQ_API_KEY as a Worker secret." }, 503, origin) };

  const bulkMatch = prompt.match(/Product list:\n([\s\S]*)$/);
  const singleMatch = prompt.match(/Product name\/model supplied by admin:\s*([\s\S]*)$/);
  const subject = (bulkMatch?.[1] || singleMatch?.[1] || prompt).trim().slice(0, 20000);
  const query = "Find current, real web sources for these exact mobile phone, battery, spare-part or accessory product models: " +
    subject + ". Prioritize manufacturer specifications, official support pages, established repair-parts catalogues and current Bangladesh retailer listings. Return exact model compatibility, technical specifications and Bangladesh Taka prices where available.";

  let searchResponse;
  try {
    searchResponse = await fetch("https://api.exa.ai/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": env.EXA_API_KEY },
      body: JSON.stringify({
        query,
        type: "auto",
        numResults: researchOptions.numResults || 4,
        contents: { text: { maxCharacters: researchOptions.maxCharacters || 650 }, maxAgeHours: 0, livecrawlTimeout: 12000 }
      })
    });
  } catch (error) {
    return { error: json({ ok: false, error: clean(error?.message, 300) || "Exa live search network request failed." }, 502, origin) };
  }
  const searchData = await searchResponse.json().catch(() => ({}));
  if (!searchResponse.ok) {
    const message = clean(searchData?.error || searchData?.message || searchData?.detail, 300);
    return { error: json({ ok: false, error: message || "Exa live search failed. Check EXA_API_KEY and the free monthly quota." }, searchResponse.status === 429 ? 429 : 502, origin) };
  }
  const results = Array.isArray(searchData?.results) ? searchData.results : [];
  const sources = results.filter(item => typeof item?.url === "string" && /^https?:\/\//i.test(item.url))
    .slice(0, researchOptions.numResults || 4).map(item => ({ title: clean(item.title || new URL(item.url).hostname, 180), url: item.url }));
  if (!sources.length) return { error: json({ ok: false, error: "Exa live search returned no usable source URLs. No unverified product data was accepted." }, 502, origin) };

  const evidence = results.slice(0, researchOptions.numResults || 4).map((item, index) =>
    "SOURCE " + (index + 1) + "\nTitle: " + clean(item.title, 180) +
    "\nURL: " + clean(item.url, 1000) +
    "\nPublished: " + clean(item.publishedDate || "not provided", 40) +
    "\nContent: " + clean(item.text || (Array.isArray(item.highlights) ? item.highlights.join(" ") : ""), researchOptions.maxCharacters || 650)
  ).join("\n\n").slice(0, researchOptions.maxEvidenceChars || 3200);

  const systemPrompt = [
    "You are a careful live-web-research product catalog specialist for a Bangladesh mobile repair and accessories retailer.",
    "Use ONLY the supplied live web search evidence for factual product specifications, exact model compatibility, warranty claims and Bangladesh prices. Do not rely on model memory or invent missing details.",
    "The source URLs are evidence references. Include factual claims only when supported by the evidence. If credible sources cannot establish a required field or current Bangladesh price, omit that field so downstream validation rejects the result.",
    "Preserve exact supplied model/SKU codes. Distinguish phone models from battery/part codes. Do not claim Original, OEM or Service Pack without source evidence.",
    "Use a positive numeric suggestedPriceBDT only when current Bangladesh retailer evidence supports it. priceBasis must state the source-based basis. Do not invent MRP.",
    "For warranty, use a source-confirmed manufacturer warranty or 'Seller warranty (confirm with supplier)' without an invented duration. Colors must be sourced or [].",
    "Return JSON only, matching the requested product object shape. Descriptions and specification keys/values must be professional English."
  ].join(" ");

  const callGroq = async (messages, tokenLimit, useJsonMode = true) => {
    try {
      const requestBody = {
        model: "openai/gpt-oss-20b",
        messages,
        temperature: 0.1,
        max_tokens: Math.min(tokenLimit, 900),
        ...(useJsonMode ? { response_format: { type: "json_object" } } : {})
      };
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.GROQ_API_KEY },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    } catch (error) {
      return { networkError: error };
    }
  };
  const callGroqWithRetry = async (messages, tokenLimit, useJsonMode = true) => {
    let result;
    for (let attempt = 0; attempt < 3; attempt++) {
      result = await callGroq(messages, tokenLimit, useJsonMode);
      if (result.networkError || result.response?.status !== 429 || attempt === 2) return result;
      const message = clean(result.data?.error?.message || result.data?.message, 500);
      const headerWait = Number(result.response.headers.get("Retry-After"));
      const bodyWait = Number(message.match(/try again in\s+([0-9.]+)\s*s/i)?.[1]);
      const waitSeconds = Number.isFinite(headerWait) && headerWait > 0 ? headerWait
        : Number.isFinite(bodyWait) && bodyWait > 0 ? bodyWait : 6;
      await new Promise(resolve => setTimeout(resolve, Math.min(Math.max(Math.ceil(waitSeconds), 1), 12) * 1000));
    }
    return result;
  };
  const userEvidence = prompt + "\n\nLIVE EXA SEARCH EVIDENCE:\n" + evidence;
  let result = await callGroqWithRetry([
    { role: "system", content: systemPrompt },
    { role: "user", content: userEvidence }
  ], maxOutputTokens);
  if (result.networkError) return { error: json({ ok: false, error: clean(result.networkError?.message, 300) || "Groq Free AI network request failed." }, 502, origin) };

  if (result.response.status === 429) {
    const message = clean(result.data?.error?.message || result.data?.message, 500);
    const headerWait = Number(result.response.headers.get("Retry-After"));
    const bodyWait = Number(message.match(/try again in\s+([0-9.]+)\s*s/i)?.[1]);
    const waitSeconds = Number.isFinite(headerWait) && headerWait > 0 ? headerWait
      : Number.isFinite(bodyWait) && bodyWait > 0 ? bodyWait : 6;
    const errorResponse = json({ ok: false, error: message || "Groq free-tier rate limit reached." }, 429, origin);
    if (Number.isFinite(waitSeconds) && waitSeconds > 0) errorResponse.headers.set("Retry-After", String(waitSeconds));
    return { error: errorResponse };
  }
  if (!result.response.ok) {
    const message = clean(result.data?.error?.message || result.data?.message, 500);
    const failedGeneration = result.data?.error?.failed_generation || result.data?.failed_generation;
    // Groq may report constrained-JSON generation failures as HTTP 400 without
    // populating failed_generation in a stable response field. Retry every 400
    // once with a deliberately short, schema-light prompt.
    if (result.response.status === 400) {
      const compactPrompt = [
        "Return exactly one valid JSON object, with no markdown or explanation.",
        "Use only facts explicitly supported by the live source excerpts below.",
        "Required keys: name, model, category. Add brand, type, warranty, badge, colors, description, specifications, suggestedPriceBDT, originalPriceBDT, priceBasis and compatibleModels only when directly supported.",
        "specifications must be a simple JSON object of short English key/value strings. compatibleModels must be an object with battery, display, parts, cover and glass arrays; use empty arrays when no compatibility is verified.",
        "Never guess. Omit unsupported optional values. Do not return null, comments, trailing commas or markdown.",
        "Product: " + subject
      ].join("\n");
      result = await callGroqWithRetry([
        { role: "system", content: "You convert live research excerpts into compact JSON. Output JSON only." },
        { role: "user", content: compactPrompt + "\nLIVE SOURCES:\n" + evidence }
      ], Math.min(maxOutputTokens, 450), false);
      if (result.networkError) return { error: json({ ok: false, error: clean(result.networkError?.message, 300) || "Groq Free AI network request failed." }, 502, origin) };
    }
  }
  if (!result.response.ok) {
    const message = clean(result.data?.error?.message || result.data?.message, 500);
    const status = result.response.status === 429 ? 429 : 502;
    return { error: json({ ok: false, error: message || "Groq Free AI request failed. No paid fallback is configured." }, status, origin) };
  }
  const output = result.data?.choices?.[0]?.message?.content;
  if (typeof output !== "string" || !output.trim()) return { error: json({ ok: false, error: "Groq returned an empty response based on live search evidence." }, 502, origin) };
  try {
    return { data: JSON.parse(output), sources, searchQueries: [query.slice(0, 240)], searchSuggestions: "" };
  } catch {
    const match = output.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return { data: JSON.parse(match[0]), sources, searchQueries: [query.slice(0, 240)], searchSuggestions: "" };
      } catch { /* Reject malformed model output below. */ }
    }
    return { error: json({ ok: false, error: "Groq returned malformed JSON after a plain-JSON retry. Retry this product; no unverified data was accepted." }, 502, origin) };
  }
}
async function generateProductDetails(env, modelName, origin) {
  const prompt = [
    "You are a live web-research product catalog specialist for a Bangladesh mobile repair and accessories retailer.",
    "MANDATORY: use Exa Live Search for this exact product before answering. Search the exact model/part code, manufacturer documents, trusted repair-part catalogs, and current Bangladesh retailer/marketplace listings. Do not answer from memory alone.",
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
  ].join("\n");
  try {
    const grounded = await requestGroundedResearch(env, prompt, 700, origin);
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
  const headers = new Headers({ "Access-Control-Allow-Methods": methods, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin" });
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
async function generateBulkProductDetails(env, data, origin) {
  const source = String(data?.text || "").trim().slice(0, 20000);
  if (source.length < 3) return json({ ok: false, error: "Paste a product/model list first." }, 400, origin);
  const categoryPrefix = clean(data?.categoryPrefix, 100);
  const defaultPrice = Number(data?.defaultPrice);
  const defaultStock = Number(data?.defaultStock);
  if (!Number.isFinite(defaultPrice) || defaultPrice < 0 || !Number.isSafeInteger(defaultStock) || defaultStock < 0) {
    return json({ ok: false, error: "Default price or stock is invalid." }, 400, origin);
  }

  // Research each model independently so one incomplete product cannot discard the others.
  const names = [...new Set(source.split(/[\r\n,;]+/)
    .map(value => value.replace(/^\s*(?:[-*•]+|\d+[.)、])\s*/, "").trim())
    .filter(value => value.length >= 2))].slice(0, 25);
  if (!names.length) return json({ ok: false, error: "No product names could be read from the supplied list." }, 400, origin);

  const products = [];
  const failedProducts = [];
  const sources = [];
  const searchQueries = [];
  for (let index = 0; index < names.length; index++) {
    const modelName = names[index];
    const prompt = [
      "Create one compact JSON product object for this exact item using only live search evidence. Return name, brand, model, category and type when verified; include only other supported fields.",
      "Do not invent specs, compatibility, warranty, colors or prices. Omit unknown optional fields. Include a short English description only when evidence supports it.",
      "For phones include verified display, processor, RAM/storage, cameras, battery/charging and network details when available. For accessories include only relevant verified specifications.",
      "Include suggestedPriceBDT and priceBasis only for a current Bangladesh retailer price. Omit unknown MRP, warranty and compatibility. Never claim OEM/original without evidence.",
      "Return a single valid compact JSON object only, no markdown. Product: " + modelName
    ].join("\n");
    try {
      let grounded = await requestGroundedResearch(env, prompt, 550, origin, {
        numResults: 4, maxCharacters: 650, maxEvidenceChars: 2600
      });
      if (grounded.error) {
        const details = await grounded.error.json().catch(() => ({}));
        failedProducts.push({ name: modelName, error: clean(details.error, 500) || "Live research failed for this product." });
        continue;
      }
      const product = normalizeGroundedProduct(grounded.data, index + 1, categoryPrefix, defaultPrice, "flexible");
      products.push(product);
      for (const item of grounded.sources || []) sources.push({ ...item, productName: modelName });
      searchQueries.push(...(grounded.searchQueries || []));
    } catch (error) {
      failedProducts.push({ name: modelName, error: clean(error?.message, 500) || "Product research or validation failed." });
    }
  }

  if (!products.length) {
    return json({
      ok: false,
      error: "No products passed live-evidence validation. Review the per-product errors and retry.",
      failedProducts,
      sources,
      searchQueries
    }, 502, origin);
  }
  return json({
    ok: true,
    products,
    failedProducts,
    sources,
    searchQueries,
    searchSuggestions: ""
  }, 200, origin);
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
    const isAiRoute = routePath.endsWith("/ai-product") || routePath.endsWith("/ai-bulk-products");
    if (isAiRoute) {
      try { await requireAdmin(request); }
      catch (error) {
        const message = clean(error?.message, 250) || "Admin sign-in required.";
        return json({ ok: false, error: message }, message.includes("admin == true") ? 403 : 401, origin);
      }
    }
    if (request.method === "GET" && routePath.endsWith("/proxy-image")) {
      const sourceUrl = requestUrl.searchParams.get("url") || "";
      if (!sourceUrl || sourceUrl.length > 2048 || !isPublicHttpUrl(sourceUrl)) return json({ ok:false, error:"A valid public HTTP(S) image or webpage URL is required." }, 400, origin);
      try { const image = await fetchPublicImageUrl(sourceUrl); const headers = corsHeaders(origin); headers.set("Content-Type", image.mimeType); headers.set("Cache-Control", "public, max-age=300"); headers.set("X-Content-Type-Options", "nosniff"); return new Response(image.bytes, { status:200, headers }); }
      catch (error) { return json({ ok:false, error:clean(error.message, 180) || "Image proxy failed." }, 502, origin); }
    }
    if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405, origin);
    // Browser requests must use an approved Origin. Native Android requests normally
    // omit Origin entirely, so allow that case without adding permissive CORS headers.
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
    const pathname = new URL(request.url).pathname.replace(/\/+$/, "");
    const maxBodyBytes = MAX_BODY_BYTES;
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
