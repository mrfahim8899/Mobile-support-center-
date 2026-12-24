import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIp, validateAllowedUrl } from "../src/server.js";

test("rejects non-HTTPS, credentials, custom ports and non-allowlisted hosts", async () => {
  await assert.rejects(() => validateAllowedUrl("http://oraimoshop.com/p/1"));
  await assert.rejects(() => validateAllowedUrl("https://user:pass@oraimoshop.com/p/1"));
  await assert.rejects(() => validateAllowedUrl("https://oraimoshop.com:8443/p/1"));
  await assert.rejects(() => validateAllowedUrl("https://evil.example/p/1"));
});

test("public IP filter blocks private and loopback ranges", () => {
  for (const ip of ["127.0.0.1","10.0.0.2","172.16.0.1","192.168.1.1","169.254.1.2","::1","fc00::1"]) assert.equal(isPublicIp(ip),false);
  assert.equal(isPublicIp("8.8.8.8"),true);
  assert.equal(isPublicIp("2606:4700:4700::1111"),true);
});
