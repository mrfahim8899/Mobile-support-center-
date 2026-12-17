import fs from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  deleteDoc,
  doc,
  getDoc,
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
  };
  await assertSucceeds(setDoc(doc(alice, "orders/cod-order"), codOrder));

  await assertSucceeds(setDoc(doc(alice, "orders/bkash-order"), {
    userId: "alice",
    paymentMethod: "bKash",
    paymentStatus: "Pending verification",
    transactionId: "BK123456",
    total: 200,
  }));

  await assertSucceeds(setDoc(doc(alice, "orders/rocket-order"), {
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

  console.log("Firestore security rules tests: PASS");
} finally {
  await testEnv.cleanup();
}
