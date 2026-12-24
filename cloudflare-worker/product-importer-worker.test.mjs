import test from "node:test";
import assert from "node:assert/strict";
import worker from "./product-importer-worker.js";

test("blocks importer requests without a Firebase admin token", async () => {
  const response = await worker.fetch(new Request("https://example.workers.dev/jobs", { method: "GET" }), {
    DB: {}, IMPORT_QUEUE: {}
  });
  assert.equal(response.status, 400);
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
  const denied = await worker.fetch(new Request("https://example.workers.dev/jobs", {
    method: "OPTIONS", headers: { Origin: "https://attacker.example" }
  }), {});
  assert.equal(denied.status, 403);
});
