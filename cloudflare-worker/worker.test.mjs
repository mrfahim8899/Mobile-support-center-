import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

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


function groundedGeminiResponse(product) {
  return {
    candidates: [{
      content: { parts: [{ text: JSON.stringify(product) }] },
      groundingMetadata: {
        webSearchQueries: ["Samsung AB463651BU battery capacity Bangladesh price"],
        searchEntryPoint: { renderedContent: "<div>Google Search suggestions</div>" },
        groundingChunks: [{ web: { uri: "https://example.com/source", title: "Verified product source", domain: "example.com" } }]
      }
    }]
  };
}

test("single-product AI requests Google Search grounding and rejects ungrounded placeholders", async () => {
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
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify(groundedGeminiResponse(product)), { status: 200 });
  };
  try {
    const request = new Request("https://worker.example/ai-product", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.31" },
      body: JSON.stringify({ modelName: "Samsung AB463651BU" })
    });
    const response = await worker.fetch(request, { GEMINI_API_KEY: "test-key" });
    assert.deepEqual(requestBody.tools, [{ googleSearch: {} }]);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.product.suggestedPriceBDT, 350);
    assert.ok(payload.sources?.length);
    assert.ok(payload.searchSuggestions);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("bulk product AI requests Google Search grounding and refuses zero-price or placeholder results", async () => {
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
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify(groundedGeminiResponse({ products: [item] })), { status: 200 });
  };
  try {
    const request = new Request("https://worker.example/ai-bulk-products", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.32" },
      body: JSON.stringify({ text: "Samsung AB463651BU", defaultPrice: 0, defaultStock: 0 })
    });
    const response = await worker.fetch(request, { GEMINI_API_KEY: "test-key" });
    assert.deepEqual(requestBody.tools, [{ googleSearch: {} }]);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.products[0].suggestedPriceBDT, 350);
    assert.ok(payload.sources?.length);
    assert.ok(payload.searchSuggestions);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
