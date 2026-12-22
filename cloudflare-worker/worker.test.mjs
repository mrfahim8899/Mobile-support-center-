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
