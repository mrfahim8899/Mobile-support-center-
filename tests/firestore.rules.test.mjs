import fs from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  collectionGroup,
  deleteDoc,
  limit,
  query,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  whereEqualTo,
} from "firebase/firestore";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085";
const [host, port] = emulator.split(":");
const testEnv = await initializeTestEnvironment({
  projectId: "demo-mobile-service-center",
  firestore: {
    host,
    port: Number(port),
    rules: fs.readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
  },
});

try {
  await testEnv.clearFirestore();
  const alice = testEnv.authenticatedContext("alice").firestore();
  const bob = testEnv.authenticatedContext("bob").firestore();
  const admin = testEnv.authenticatedContext("admin", { admin: true }).firestore();

  // Store configuration can be read by the customer app, but only admins may change it.
  await assertSucceeds(setDoc(doc(admin, "app_config/store_settings"), {
    store: { name: "Mobile Service Center" },
    coupons: [],
  }));
  await assertSucceeds(getDoc(doc(alice, "app_config/store_settings")));
  await assertFails(setDoc(doc(alice, "app_config/customer-write"), { value: true }));
  await assertFails(updateDoc(doc(alice, "app_config/store_settings"), { "store.name": "Tampered" }));
  await assertSucceeds(updateDoc(doc(admin, "app_config/store_settings"), { "store.name": "Mobile Service Center" }));

  const codOrder = {
    userId: "alice",
    paymentMethod: "Cash on Delivery",
    paymentStatus: "Unpaid - Cash on Delivery",
    transactionId: "",
    total: 100,
    status: "Pending",
  };
  await assertSucceeds(setDoc(doc(alice, "orders/cod-order"), codOrder));
  await assertSucceeds(updateDoc(doc(alice, "orders/cod-order"), {
    status: "Cancelled",
    trackingStatus: "Cancelled",
    statusHistory: [{ status: "Cancelled", note: "Cancelled by customer", at: Date.now() }],
    cancelledAt: new Date(),
  }));

  await assertSucceeds(setDoc(doc(alice, "orders/bkash-order"), {
    userId: "alice",
    paymentMethod: "bKash",
    paymentStatus: "Pending verification",
    transactionId: "BK123456",
    total: 200,
  }));

  await assertSucceeds(setDoc(doc(alice, "orders/verified-order"), {
    userId: "alice",
    paymentMethod: "bKash",
    paymentStatus: "Pending verification",
    transactionId: "BK123456",
    status: "Verified",
    total: 200,
  }));
  await assertFails(updateDoc(doc(alice, "orders/verified-order"), {
    status: "Cancelled",
    trackingStatus: "Cancelled",
  }));

  await assertSucceeds(setDoc(doc(alice, "orders/rocket-order"), {
    userId: "alice",
    paymentMethod: "Rocket",
    paymentStatus: "Pending verification",
    transactionId: "RK123456",
    total: 300,
  }));

  await assertSucceeds(setDoc(doc(alice, "users/alice/orders/mirrored-order"), {
    userId: "alice",
    paymentMethod: "Cash on Delivery",
    paymentStatus: "Unpaid - Cash on Delivery",
    transactionId: "",
    total: 125,
    status: "Pending",
  }));
  const mirroredOrderRef = doc(alice, "users/alice/orders/mirrored-order");
  await assertSucceeds(getDoc(mirroredOrderRef));
  await assertFails(getDoc(doc(bob, "users/alice/orders/mirrored-order")));
  await assertSucceeds(updateDoc(doc(admin, "users/alice/orders/mirrored-order"), {
    status: "Shipped",
    trackingStatus: "Shipped",
    statusHistory: [{ status: "Shipped", note: "Dispatched", at: Date.now() }],
  }));
  const mirroredAfterAdminUpdate = await assertSucceeds(getDoc(mirroredOrderRef));
  if (mirroredAfterAdminUpdate.data().trackingStatus !== "Shipped") {
    throw new Error("Admin tracking update was not readable from the customer order mirror.");
  }
  const adminOrders = await assertSucceeds(getDocs(collectionGroup(admin, "orders")));
  if (adminOrders.size !== 5) {
    throw new Error("Admin collection-group orders query returned an unexpected document count: " + adminOrders.size);
  }

  await assertSucceeds(setDoc(doc(admin, "posSales/pos-sale-1"), {
    saleId: "pos-sale-1",
    source: "admin_pos",
    total: 250,
    paymentMethod: "Cash",
    status: "Completed",
    createdBy: "admin",
  }));
  await assertFails(setDoc(doc(alice, "posSales/customer-sale"), {
    saleId: "customer-sale",
    source: "admin_pos",
    total: 250,
  }));
  await assertFails(getDoc(doc(alice, "posSales/pos-sale-1")));
  await assertSucceeds(getDoc(doc(admin, "posSales/pos-sale-1")));

  await assertFails(setDoc(doc(alice, "orders/invalid-wallet-order"), {
    userId: "alice",
    paymentMethod: "Nagad",
    paymentStatus: "Pending verification",
    transactionId: "",
    total: 100,
  }));

  await assertFails(getDoc(doc(bob, "orders/cod-order")));
  await assertFails(updateDoc(doc(alice, "orders/cod-order"), { paymentStatus: "Verified" }));

  const repairRef = doc(alice, "users/alice/repairOrders/repair-1");
  await assertSucceeds(setDoc(repairRef, {
    orderId: "repair-1",
    status: "Pending",
    customDescription: "Screen damage",
  }));
  await assertSucceeds(updateDoc(repairRef, { status: "Cancelled" }));
  await assertFails(updateDoc(repairRef, { customDescription: "Changed by customer" }));
  await assertFails(deleteDoc(repairRef));

  await assertSucceeds(setDoc(doc(admin, "products/test-product"), {
    id: 1,
    name: "Test product",
    price: 10,
    category: "Accessories",
  }));
  await assertFails(setDoc(doc(alice, "products/customer-write"), {
    id: 2,
    name: "Not allowed",
    price: 10,
    category: "Accessories",
  }));
  await assertSucceeds(getDoc(doc(bob, "products/test-product")));

  // Customer feedback is stored under products/{productId}/reviews|questions.
  await assertSucceeds(setDoc(doc(alice, "products/test-product/reviews/review-1"), {
    productId: 1,
    userId: "alice",
    userName: "Alice",
    message: "Good product",
  }));
  await assertSucceeds(setDoc(doc(alice, "products/test-product/questions/question-1"), {
    productId: 1,
    userId: "alice",
    userName: "Alice",
    message: "Is this compatible?",
  }));

  const customerReviewGroup = await assertSucceeds(getDocs(
    query(collectionGroup(alice, "reviews"), whereEqualTo("userId", "alice"), limit(50))
  ));
  if (customerReviewGroup.size !== 1) {
    throw new Error("Customer collection-group review query returned an unexpected document count.");
  }
  const publicReviewGroup = await assertSucceeds(getDocs(
    query(collectionGroup(bob, "reviews"), limit(10))
  ));
  if (publicReviewGroup.size !== 1) {
    throw new Error("Public collection-group review query returned an unexpected document count.");
  }

  // The Admin Panel uses collection-group queries for repairOrders, reviews and questions.
  const adminRepairs = await assertSucceeds(getDocs(collectionGroup(admin, "repairOrders")));
  const adminReviews = await assertSucceeds(getDocs(collectionGroup(admin, "reviews")));
  const adminQuestions = await assertSucceeds(getDocs(collectionGroup(admin, "questions")));
  if (adminRepairs.size !== 1 || adminReviews.size !== 1 || adminQuestions.size !== 1) {
    throw new Error("Admin collection-group query returned an unexpected document count.");
  }
  await assertFails(getDocs(collectionGroup(alice, "repairOrders")));


  // URL Product Importer: job/draft/private records are admin-only and clients cannot publish.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const privileged = context.firestore();
    await setDoc(doc(privileged, "productImportJobs/import-job-1"), {
      sourceUrl: "https://oraimoshop.com/product/example",
      createdBy: "admin",
      jobStatus: "needs_review",
      productStatus: "draft",
      draftId: "import-job-1"
    });
    await setDoc(doc(privileged, "productImportDrafts/import-job-1"), {
      sourceUrl: "https://oraimoshop.com/product/example",
      jobStatus: "needs_review",
      productStatus: "draft",
      title_en: "Oraimo Charger",
      title_bn: null,
      brand: "Oraimo",
      sku: "MSC-EXAMPLE",
      category: "Charger",
      barcode: null,
      sourcePrice: 1000,
      sourceCurrency: "BDT",
      costPrice: null,
      mrp: null,
      sellingPrice: 1000,
      stock: null,
      warranty: null,
      compatibleModels: null,
      shortDesc_en: "20W charger",
      shortDesc_bn: null,
      specs: null,
      variants: null,
      images: [],
      warnings: [],
      imageStatus: "pending",
      fieldSources: {}
    });
    await setDoc(doc(privileged, "productImportPrivate/imported-product-1"), {
      sourceUrl: "https://oraimoshop.com/product/example",
      costPrice: 700,
      sourcePrice: 1000,
      sourceCurrency: "BDT",
      barcode: null,
      fieldSources: {}
    });
  });

  await assertFails(getDoc(doc(alice, "productImportJobs/import-job-1")));
  await assertFails(getDoc(doc(alice, "productImportDrafts/import-job-1")));
  await assertFails(getDoc(doc(alice, "productImportPrivate/imported-product-1")));
  await assertSucceeds(getDoc(doc(admin, "productImportJobs/import-job-1")));
  await assertSucceeds(getDoc(doc(admin, "productImportDrafts/import-job-1")));
  await assertSucceeds(getDoc(doc(admin, "productImportPrivate/imported-product-1")));
  await assertFails(setDoc(doc(admin, "productImportJobs/client-created"), { jobStatus: "queued" }));
  await assertFails(setDoc(doc(admin, "productImportDrafts/client-created"), { productStatus: "draft" }));
  await assertSucceeds(updateDoc(doc(admin, "productImportDrafts/import-job-1"), { title_bn: "ওরাইমো চার্জার" }));
  await assertFails(updateDoc(doc(admin, "productImportDrafts/import-job-1"), { productStatus: "published" }));
  await assertFails(updateDoc(doc(admin, "productImportDrafts/import-job-1"), { jobStatus: "imported" }));
  await assertFails(deleteDoc(doc(admin, "productImportDrafts/import-job-1")));

  console.log("Firestore security rules tests: PASS");
} finally {
  await testEnv.cleanup();
}
