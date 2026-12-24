import test from "node:test";
import assert from "node:assert/strict";
import worker, { validateProductUrl, parsePage, readHtmlLimited } from "./product-importer-worker.js";

test("blocks importer requests without a Firebase admin token", async () => {
  const response = await worker.fetch(new Request("https://example.workers.dev/jobs", { method: "GET" }), {
    DB: {}, IMPORT_QUEUE: {}
  });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Admin sign-in required/);
});

test("rejects unapproved browser origins", async () => {
  const response = await worker.fetch(new Request("https://example.workers.dev/jobs", {
    method: "GET", headers: { Origin: "https://attacker.example" }
  }), { DB: {}, IMPORT_QUEUE: {} });
  assert.equal(response.status, 403);
});

test("preflight only allows the configured GitHub Pages origin", async () => {
  const allowed = await worker.fetch(new Request("https://example.workers.dev/jobs", {
    method: "OPTIONS", headers: { Origin: "https://mrfahim8899.github.io" }
  }), {});
  assert.equal(allowed.status, 204);
  assert.match(allowed.headers.get("Access-Control-Allow-Methods") || "", /DELETE/);
  const denied = await worker.fetch(new Request("https://example.workers.dev/jobs", {
    method: "OPTIONS", headers: { Origin: "https://attacker.example" }
  }), {});
  assert.equal(denied.status, 403);
});

test("accepts public HTTPS product URLs from arbitrary domains", () => {
  assert.equal(validateProductUrl("https://oraimoshop.com/product/example"), "https://oraimoshop.com/product/example");
  assert.equal(validateProductUrl("https://www.oraimoshop.com/product/example"), "https://www.oraimoshop.com/product/example");
  assert.equal(validateProductUrl("https://shop.example.co.uk/products/item-123"), "https://shop.example.co.uk/products/item-123");
  assert.equal(validateProductUrl("https://store.example/products?id=12"), "https://store.example/products?id=12");
  for (const url of [
    "http://oraimoshop.com/product/example",
    "https://oraimoshop.com.evil.example/product",
    "https://user:pass@oraimoshop.com/product",
    "https://oraimoshop.com:8443/product",
    "https://example.com/",
    "https://127.0.0.1/private",
    "https://localhost/admin"
  ]) assert.throws(() => validateProductUrl(url));
});

test("extracts verified JSON-LD fields and leaves unknown commercial values null", () => {
  const html = '<html><script type="application/ld+json">{"@type":"Product","name":"Oraimo Charger","brand":{"name":"Oraimo"},"sku":"OC-20W","offers":{"price":"799","priceCurrency":"BDT"},"image":"https://oraimoshop.com/images/charger.jpg"}</script></html>';
  const draft = parsePage(html, "https://oraimoshop.com/product/charger");
  assert.equal(draft.title_en, "Oraimo Charger");
  assert.equal(draft.brand, "Oraimo");
  assert.equal(draft.sku, "OC-20W");
  assert.equal(draft.sourcePrice, 799);
  assert.equal(draft.sourceCurrency, "BDT");
  assert.equal(draft.costPrice, null);
  assert.equal(draft.mrp, null);
  assert.equal(draft.stock, null);
  assert.equal(draft.compatibleModels, null);
  assert.equal(draft.jobStatus, "needs_review");
  assert.equal(draft.productStatus, "draft");
  assert.equal(draft.imageStatus, "missing");
});

test("extracts nested JSON-LD graph, category, availability, multiple images and specifications", () => {
  const html = '<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Fast Charger","category":"Mobile Charger","brand":{"name":"Example"},"image":["https://shop.example/a.webp","https://shop.example/b.webp"],"additionalProperty":[{"name":"Output","value":"20W"}],"offers":{"price":"20.50","priceCurrency":"USD","availability":"https://schema.org/InStock"}}]}</script>';
  const draft = parsePage(html, "https://shop.example/products/fast-charger");
  assert.equal(draft.title_en, "Fast Charger");
  assert.equal(draft.category, "Charger");
  assert.equal(draft.sourceAvailability, "InStock");
  assert.equal(draft.images.length, 2);
  assert.equal(draft.specs.Output, "20W");
  assert.equal(draft.sourcePrice, 20.5);
  assert.equal(draft.sourceCurrency, "USD");
});

test("extracts OpenGraph fallback metadata when JSON-LD is absent", () => {
  const html = '<html><head><meta property="og:title" content="Oraimo FreePods"><meta property="og:description" content="Bluetooth earbuds"><meta property="og:image" content="https://oraimoshop.com/images/freepods.jpg"></head></html>';
  const draft = parsePage(html, "https://oraimoshop.com/product/freepods");
  assert.equal(draft.title_en, "Oraimo FreePods");
  assert.equal(draft.shortDesc_en, "Bluetooth earbuds");
  assert.equal(draft.imageCandidate, "https://oraimoshop.com/images/freepods.jpg");
});

test("rejects private-network image URLs during extraction", () => {
  const html = '<meta property="og:image" content="https://127.0.0.1/private.jpg">';
  const draft = parsePage(html, "https://shop.example/products/item");
  assert.equal(draft.imageCandidate, null);
  assert.equal(draft.images.length, 0);
});

test("limits streamed product HTML before buffering oversized pages", async () => {
  assert.equal(await readHtmlLimited(new Response("<html>ok</html>"), 32), "<html>ok</html>");
  await assert.rejects(() => readHtmlLimited(new Response("x".repeat(33)), 32), /size limit/);
});
