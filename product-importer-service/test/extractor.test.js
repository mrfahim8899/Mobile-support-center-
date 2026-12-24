import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIp, validateAllowedUrl, numericPrice, parseHtml, draftFrom, categoryFor, isCaptchaHtml } from "../src/server.js";
test("rejects insecure and non-allowlisted URLs", async () => {
 await assert.rejects(() => validateAllowedUrl("http://oraimoshop.com/p/1"));
 await assert.rejects(() => validateAllowedUrl("https://user:pass@oraimoshop.com/p/1"));
 await assert.rejects(() => validateAllowedUrl("https://oraimoshop.com:8443/p/1"));
 await assert.rejects(() => validateAllowedUrl("https://evil.example/p/1"));
});
test("public IP filter blocks private, loopback and link-local ranges", () => {
 for (const ip of ["127.0.0.1","10.0.0.2","172.16.0.1","192.168.1.1","169.254.1.2","::1","fc00::1","ff02::1","2001:db8::1"]) assert.equal(isPublicIp(ip),false);
 assert.equal(isPublicIp("8.8.8.8"),true); assert.equal(isPublicIp("2606:4700:4700::1111"),true);
});
test("parses JSON-LD and OpenGraph without inventing unknown values", () => {
 const html = '<html><head><meta property="og:title" content="Oraimo PowerCube"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Oraimo PowerCube 20","brand":{"@type":"Brand","name":"Oraimo"},"sku":"OCW-E106S","image":["https://oraimoshop.com/images/powercube.jpg"],"offers":{"price":"1299","priceCurrency":"BDT","availability":"https://schema.org/InStock"}}</script></head><body><h1>PowerCube 20</h1></body></html>';
 const result = parseHtml(html,"https://oraimoshop.com/product/powercube");
 assert.equal(result.title,"Oraimo PowerCube 20"); assert.equal(result.brand,"Oraimo"); assert.equal(result.sku,"OCW-E106S");
 assert.equal(result.sourcePrice,1299); assert.equal(result.sourceCurrency,"BDT"); assert.equal(result.stock,true); assert.equal(result.barcode,null);
  assert.equal(isCaptchaHtml("<html>verify you are human</html>"),true);
  assert.equal(isCaptchaHtml("<html><h1>Product</h1></html>"),false);
 assert.equal(numericPrice("৳ 1,299"),1299); assert.equal(numericPrice("unknown"),null);
});
test("draft keeps unknowns null and supports Other category", () => {
 const draft = draftFrom({sourceUrl:"https://oraimoshop.com/product/unknown",title:"Unknown product",brand:null,sku:null,barcode:null,sourcePrice:null,sourceCurrency:null,description:null,specs:{},images:[],fieldSources:{}}, "a".repeat(32));
 assert.equal(draft.costPrice,null); assert.equal(draft.mrp,null); assert.equal(draft.stock,null); assert.equal(draft.sourcePrice,null);
 assert.equal(draft.sourceCurrency,null); assert.equal(draft.compatibleModels,null); assert.equal(draft.productStatus,"draft");
 assert.equal(draft.jobStatus,"needs_review"); assert.equal(draft.imageStatus,"pending"); assert.equal(categoryFor("Mystery accessory"),"Other");
});