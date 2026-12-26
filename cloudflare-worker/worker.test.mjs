import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";
import { webcrypto } from "node:crypto";

globalThis.crypto ??= webcrypto;
const testKeyPair = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const testPublicJwk = { ...(await webcrypto.subtle.exportKey("jwk", testKeyPair.publicKey)), kid: "msc-test-key" };
const base64url = value => Buffer.from(value).toString("base64url");
const nowSeconds = Math.floor(Date.now() / 1000);
const tokenHeader = base64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: testPublicJwk.kid }));
const tokenClaims = base64url(JSON.stringify({ aud: "gen-lang-client-0403862543", iss: "https://securetoken.google.com/gen-lang-client-0403862543", sub: "test-admin", iat: nowSeconds, exp: nowSeconds + 3600, admin: true }));
const unsignedToken = tokenHeader + "." + tokenClaims;
const signature = base64url(await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", testKeyPair.privateKey, new TextEncoder().encode(unsignedToken)));
const adminAuthorization = "Bearer " + unsignedToken + "." + signature;
function aiRequest(url, init) { const headers = new Headers(init.headers || {}); headers.set("Authorization", adminAuthorization); return new Request(url, { ...init, headers }); }
function setMockFetch(handler) { setMockFetch(async (url, options = {}) => { if (String(url).includes("securetoken@system.gserviceaccount.com")) return new Response(JSON.stringify({ keys: [testPublicJwk] }), { status: 200 }); return handler(url, options); }; }

const originalFetch = globalThis.fetch;

test("accepts a valid Android-style POST without an Origin header", async () => {
  let telegramCalled = false;
  globalThis.fetch = async (url, options) => {
    telegramCalled = String(url).includes("api.telegram.org/bot");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.equal(body.chat_id, "test-chat");
    assert.match(body.text, /Android customer/);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    const request = new Request("https://worker.example/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.21" },
      body: JSON.stringify({
        type: "order",
        orderId: "ORD-ANDROID-1",
        customerName: "Android customer",
        phone: "01712345678",
        address: "Pekua",
        items: [{ name: "Charger", quantity: 1 }],
        total: 500,
        paymentMethod: "Cash on Delivery"
      })
    });
    const response = await worker.fetch(request, { BOT_TOKEN: "test-token", CHAT_ID: "test-chat" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(telegramCalled, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("continues to reject unapproved browser Origins", async () => {
  const request = new Request("https://worker.example/notify", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Origin": "https://untrusted.example", "CF-Connecting-IP": "198.51.100.22" },
    body: JSON.stringify({ type: "order" })
  });
  const response = await worker.fetch(request, { BOT_TOKEN: "test-token", CHAT_ID: "test-chat" });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "Origin not allowed");
});


function mockResearchResponse(product, capture = () => {}) {
  return async (url, options = {}) => {
    if (String(url).includes("api.exa.ai/search")) {
      return new Response(JSON.stringify({
        results: [{ title: "Verified product source", url: "https://example.com/source", text: "Verified battery capacity 1200 mAh, voltage 3.7 V, compatible devices Samsung SGH-D900 and E900. Bangladesh retailer listing around BDT 350." }]
      }), { status: 200 });
    }
    capture(JSON.parse(options.body || "{}"));
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(product) } }]
    }), { status: 200 });
  };
}

test("rejects unauthenticated AI requests before using provider API keys", async () => {
  let providerCalled = false;
  const original = globalThis.fetch;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("Provider must not be called"); };
  try {
    const request = new Request("https://worker.example/ai-product", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.29" },
      body: JSON.stringify({ modelName: "Samsung AB463651BU" })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(response.status, 401);
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("single-product AI uses Exa live sources and Groq Free AI", async () => {
  const product = {
    name: "Samsung AB463651BU Battery",
    brand: "Samsung",
    model: "AB463651BU",
    warranty: "Seller warranty (confirm with supplier)",
    category: "Battery",
    type: "Lithium-ion replacement battery",
    badge: "",
    colors: [],
    description: "A replacement battery designed for compatible Samsung devices. Its documented capacity and voltage support informed replacement selection. Confirm the exact connector and device compatibility before installation.",
    specifications: {
      "Capacity (mAh)": "1200 mAh",
      "Voltage": "3.7 V",
      "Battery Type": "Li-Ion",
      "Connector Type": "3-pin",
      "Compatible Models": "Samsung SGH-D900, Samsung E900"
    },
    suggestedPriceBDT: 350,
    priceBasis: "Current Bangladesh retailer listings around ৳350"
  };
  const originalFetch = globalThis.fetch;
  let requestBody;
  setMockFetch(mockResearchResponse(product, body => { requestBody = body; }));
  try {
    const request = aiRequest("https://worker.example/ai-product", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.31" },
      body: JSON.stringify({ modelName: "Samsung AB463651BU" })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(requestBody.model, "openai/gpt-oss-20b");
    assert.deepEqual(requestBody.response_format, { type: "json_object" });
    assert.match(requestBody.messages[1].content, /LIVE EXA SEARCH EVIDENCE/);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.product.suggestedPriceBDT, 350);
    assert.ok(payload.sources?.length);
    assert.ok(payload.sources.some(source => source.url === "https://example.com/source"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("bulk product AI uses Exa live sources and Groq Free AI", async () => {
  const item = {
    name: "Samsung AB463651BU Battery",
    brand: "Samsung",
    model: "AB463651BU",
    warranty: "Seller warranty (confirm with supplier)",
    category: "Battery",
    type: "Lithium-ion replacement battery",
    colors: [],
    description: "A replacement battery designed for compatible Samsung devices. Its documented capacity and voltage support informed replacement selection. Confirm the exact connector and device compatibility before installation.",
    specifications: {
      "Capacity (mAh)": "1200 mAh",
      "Voltage": "3.7 V",
      "Battery Type": "Li-Ion",
      "Connector Type": "3-pin",
      "Compatible Models": "Samsung SGH-D900, Samsung E900"
    },
    badge: "",
    suggestedPriceBDT: 350,
    priceBasis: "Current Bangladesh retailer listings around ৳350"
  };
  const originalFetch = globalThis.fetch;
  let requestBody;
  setMockFetch(mockResearchResponse(item, body => { requestBody = body; }));
  try {
    const request = aiRequest("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.32" },
      body: JSON.stringify({ text: "Samsung AB463651BU", defaultPrice: 0, defaultStock: 0 })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(requestBody.model, "openai/gpt-oss-20b");
    assert.deepEqual(requestBody.response_format, { type: "json_object" });
    assert.match(requestBody.messages[1].content, /LIVE EXA SEARCH EVIDENCE/);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.products[0].suggestedPriceBDT, 350);
    assert.ok(payload.sources?.length);
    assert.ok(payload.sources.some(source => source.url === "https://example.com/source"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("single-product AI refuses zero prices and placeholder specifications", async () => {
  const invalidProduct = {
    name: "Samsung AB463651BU Battery",
    brand: "Samsung",
    model: "AB463651BU",
    warranty: "Seller warranty (confirm with supplier)",
    category: "Battery",
    type: "Replacement battery",
    colors: [],
    description: "A replacement battery for compatible Samsung devices. Check the connector and fit before installation. Verify the exact device variant with the supplier.",
    specifications: {
      "Capacity (mAh)": "Not reliably available",
      "Voltage": "3.7 V",
      "Battery Type": "Li-Ion",
      "Connector Type": "3-pin",
      "Compatible Models": "Samsung SGH-D900"
    },
    suggestedPriceBDT: 0,
    priceBasis: ""
  };
  const originalFetch = globalThis.fetch;
  setMockFetch(mockResearchResponse(invalidProduct));
  try {
    const request = new Request("https://worker.example/ai-product", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.33" },
      body: JSON.stringify({ modelName: "Samsung AB463651BU" })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.match(payload.error, /Missing:/);
    assert.equal("product" in payload, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("bulk product AI accepts partial verified details and leaves missing price and invalid MRP blank", async () => {
  const partialProduct = {
    name: "Hoco C12 20W Fast Charger",
    brand: "Hoco",
    model: "C12",
    category: "Charger",
    type: "USB wall charger",
    specifications: {
      "Output Power": "20W",
      "Connector Type": "USB-A",
      "Fast Charging Protocol": "Not reliably available"
    },
    suggestedPriceBDT: 0,
    priceBasis: "",
    originalPriceBDT: 0
  };
  const originalFetch = globalThis.fetch;
  setMockFetch(mockResearchResponse(partialProduct));
  try {
    const request = new Request("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.34" },
      body: JSON.stringify({ text: "Hoco C12 20W Fast Charger", defaultPrice: 0, defaultStock: 0 })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.products.length, 1);
    assert.equal(payload.products[0].name, "Hoco C12 20W Fast Charger");
    assert.equal(payload.products[0].suggestedPriceBDT, null);
    assert.equal("originalPriceBDT" in payload.products[0], false);
    assert.deepEqual(payload.products[0].specifications, { "Output Power": "20W", "Connector Type": "USB-A" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("single-product AI rejects results without Exa live search sources", async () => {
  const originalFetch = globalThis.fetch;
  setMockFetch(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }));
  try {
    const request = new Request("https://worker.example/ai-product", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.35" },
      body: JSON.stringify({ modelName: "Samsung AB463651BU" })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.match(payload.error, /Exa live search returned no usable source URLs/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("bulk product research keeps valid products when another model fails validation", async () => {
  const valid = {
    name: "Samsung AB463651BU Battery", brand: "Samsung", model: "AB463651BU",
    warranty: "Seller warranty (confirm with supplier)", category: "Battery",
    type: "Lithium-ion replacement battery", colors: [],
    description: "A replacement battery designed for compatible Samsung devices. Its documented capacity and voltage support informed replacement selection. Confirm the exact connector and device compatibility before installation.",
    specifications: { "Capacity (mAh)": "1200 mAh", "Voltage": "3.7 V", "Battery Type": "Li-Ion", "Connector Type": "3-pin", "Compatible Models": "Samsung SGH-D900, Samsung E900" },
    suggestedPriceBDT: 350, priceBasis: "Current Bangladesh retailer listing around BDT 350"
  };
  const invalid = { ...valid, name: "", model: "", category: "Smartphone", type: "Android smartphone", specifications: {} };
  const original = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.exa.ai/search")) {
      return new Response(JSON.stringify({ results: [{ title: "Product source", url: "https://example.com/source", text: "Verified product details and Bangladesh listing." }] }), { status: 200 });
    }
    groqCalls++;
    const body = JSON.parse(options.body || "{}");
    const isBattery = body.messages?.[1]?.content?.includes("Samsung AB463651BU");
    const product = isBattery ? valid : invalid;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(product) } }] }), { status: 200 });
  });
  try {
    const request = aiRequest("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.41" },
      body: JSON.stringify({ text: "Samsung AB463651BU\nSamsung Galaxy A05", defaultPrice: 0, defaultStock: 10 })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.products.length, 1);
    assert.equal(payload.products[0].model, "AB463651BU");
    assert.equal(payload.failedProducts.length, 1);
    assert.match(payload.failedProducts[0].error, /Model \/ SKU/);
    assert.equal(groqCalls, 2);
  } finally {
    globalThis.fetch = original;
  }
});


test("bulk product AI retries Groq rate limits using the provider wait time", async () => {
  const product = {
    name: "Vivo Y04", brand: "Vivo", model: "Y04", category: "Smartphone",
    type: "Android smartphone", specifications: { "Display": "6.56 inches" }
  };
  let groqCalls = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.exa.ai/search")) {
      return new Response(JSON.stringify({ results: [{ title: "Source", url: "https://example.com/vivo-y04", text: "Vivo Y04 product page." }] }), { status: 200 });
    }
    groqCalls++;
    if (groqCalls === 1) return new Response(JSON.stringify({ error: { message: "Rate limit. Please try again in 0.01s." } }), { status: 429 });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(product) } }] }), { status: 200 });
  };
  try {
    const request = new Request("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.61" },
      body: JSON.stringify({ text: "Vivo Y04", defaultPrice: 0, defaultStock: 0 })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.products.length, 1);
    assert.equal(groqCalls, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("bulk product AI retries Groq failed_generation with a compact JSON prompt", async () => {
  const product = {
    name: "OPPO A3x", brand: "OPPO", model: "A3x", category: "Smartphone",
    type: "Android smartphone", specifications: { "Display": "6.67 inches" }
  };
  let groqCalls = 0;
  let compactPromptSeen = false;
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.exa.ai/search")) {
      return new Response(JSON.stringify({ results: [{ title: "Source", url: "https://example.com/oppo-a3x", text: "OPPO A3x product page." }] }), { status: 200 });
    }
    groqCalls++;
    const body = JSON.parse(options.body || "{}");
    if (groqCalls === 1) return new Response(JSON.stringify({
      error: { message: "Failed to generate JSON. Please adjust your prompt.", code: "failed_generation", failed_generation: "partial output" }
    }), { status: 400 });
    compactPromptSeen = body.messages?.[0]?.content?.includes("compact JSON") === true;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(product) } }] }), { status: 200 });
  };
  try {
    const request = new Request("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.62" },
      body: JSON.stringify({ text: "OPPO A3x", defaultPrice: 0, defaultStock: 0 })
    });
    const response = await worker.fetch(request, { EXA_API_KEY: "exa-test-key", GROQ_API_KEY: "groq-test-key" });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.products.length, 1);
    assert.equal(groqCalls, 2);
    assert.equal(compactPromptSeen, true);
  } finally {
    globalThis.fetch = original;
  }
});
