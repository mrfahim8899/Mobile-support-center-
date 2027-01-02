import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(
  new URL("../app/src/main/java/com/example/viewmodel/MainViewModel.kt", import.meta.url),
  "utf8"
);

function section(start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `Missing source section: ${start}`);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(to, -1, `Missing end marker: ${end}`);
  return source.slice(from, to);
}

test("legacy product fallback cannot leave the canonical product listener running beside it", () => {
  const fallback = section("private fun attachLegacyProductsListener()", "private fun publishLoadedProducts()");
  assert.match(fallback, /productsListener\?\.remove\(\)/);
  assert.match(fallback, /productsListener = null/);
  assert.ok(fallback.indexOf("productsListener?.remove()") < fallback.indexOf('legacyProductsListener = db.collection("products")'));
});

test("account history and personal reviews are not read during sign-in", () => {
  const login = section(
    "private fun loadUserData(uid: String)",
    "private fun loadAccountData(uid: String)"
  );
  assert.doesNotMatch(login, /loadMyReviews\s*\(/);
  assert.doesNotMatch(login, /ordersListener\s*=|repairsListener\s*=/);
});

test("account reads start only when the Account screen is opened", () => {
  const account = section(
    "private fun loadAccountData(uid: String)",
    "private fun stopAccountData()"
  );
  assert.match(account, /loadMyReviews\(uid\)/);
  assert.match(account, /ordersListener\s*=\s*db\.collection/);
  assert.match(account, /repairsListener\s*=\s*db\.collection/);
  assert.match(account, /\.limit\(50\)/);
  assert.match(account, /\.limit\(20\)/);
});

test("account listeners stop when navigating away, going back, or signing out", () => {
  const navigate = section("fun navigateTo(screen: Screen)", "fun goBack(): Boolean");
  const goBack = section("fun goBack(): Boolean", "fun setCategory(category: String)");
  const stop = section("private fun stopAccountData()", "private fun loadMyReviews(uid: String)");
  const signOut = section("fun signOut()", "private fun cartItemDocumentId");
  assert.match(navigate, /screen == Screen\.Account[\s\S]*loadAccountData/);
  assert.match(navigate, /else\s*\{\s*stopAccountData\(\)/);
  assert.match(goBack, /target == Screen\.Account[\s\S]*loadAccountData/);
  assert.match(goBack, /else\s*\{\s*stopAccountData\(\)/);
  assert.match(stop, /ordersListener\?\.remove\(\)/);
  assert.match(stop, /repairsListener\?\.remove\(\)/);
  assert.match(signOut, /stopAccountData\(\)/);
});

test("product catalogue and public feedback remain separate from account-only reads", () => {
  const init = section("init {", "fun setRememberedEmail");
  assert.match(init, /loadProducts\(\)/);
  assert.match(init, /loadAppSettings\(\)/);
  const initialProductLoad = section(
    "private fun finishInitialProductLoadIfNeeded()",
    "fun loadMoreProducts()"
  );
  assert.match(initialProductLoad, /loadCustomerReviews\(\)/);
  assert.match(initialProductLoad, /loadCartItems\(uid\)/);
  assert.match(initialProductLoad, /if \(accountDataUid == uid\) loadMyReviews\(uid\)/);
});
