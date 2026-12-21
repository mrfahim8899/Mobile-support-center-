import fs from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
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

  await assertFails(setDoc(doc(alice, "orders/rocket-order"), {
    userId: "alice",
    paymentMethod: "Rocket",
    paymentStatus: "Pending verification",
    transactionId: "RK123456",
    total: 300,
  }));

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

  // The Admin Panel uses collection-group queries for repairOrders, reviews and questions.
  const adminRepairs = await assertSucceeds(getDocs(collectionGroup(admin, "repairOrders")));
  const adminReviews = await assertSucceeds(getDocs(collectionGroup(admin, "reviews")));
  const adminQuestions = await assertSucceeds(getDocs(collectionGroup(admin, "questions")));
  if (adminRepairs.size !== 1 || adminReviews.size !== 1 || adminQuestions.size !== 1) {
    throw new Error("Admin collection-group query returned an unexpected document count.");
  }
  await assertFails(getDocs(collectionGroup(alice, "repairOrders")));

  console.log("Firestore security rules tests: PASS");
} finally {
  await testEnv.cleanup();
}
