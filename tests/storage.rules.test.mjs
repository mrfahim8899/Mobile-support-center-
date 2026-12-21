import fs from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  deleteObject,
  getBytes,
  ref,
  uploadBytes,
} from "firebase/storage";

const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST || "127.0.0.1:9199";
const [host, port] = emulator.split(":");
const testEnv = await initializeTestEnvironment({
  projectId: "demo-mobile-service-center",
  storage: {
    host,
    port: Number(port),
    rules: fs.readFileSync(new URL("../storage.rules", import.meta.url), "utf8"),
  },
});

const image = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
const imageMetadata = { contentType: "image/jpeg" };

try {
  await testEnv.clearStorage();

  const alice = testEnv.authenticatedContext("alice").storage();
  const bob = testEnv.authenticatedContext("bob").storage();
  const admin = testEnv.authenticatedContext("admin", { admin: true }).storage();
  const anonymous = testEnv.unauthenticatedContext().storage();

  const repairPath = "repair-photos/alice/repair.jpg";
  await assertSucceeds(uploadBytes(ref(alice, repairPath), image, imageMetadata));
  await assertSucceeds(getBytes(ref(alice, repairPath)));
  await assertFails(getBytes(ref(bob, repairPath)));
  await assertSucceeds(getBytes(ref(admin, repairPath)));
  await assertFails(uploadBytes(ref(bob, "repair-photos/alice/other.jpg"), image, imageMetadata));

  const productPath = "product-images/101/product.jpg";
  await assertFails(uploadBytes(ref(alice, productPath), image, imageMetadata));
  await assertSucceeds(uploadBytes(ref(admin, productPath), image, imageMetadata));
  await assertSucceeds(getBytes(ref(anonymous, productPath)));

  await assertFails(uploadBytes(
    ref(admin, "product-images/102/not-an-image.bin"),
    new Uint8Array([1, 2, 3]),
    { contentType: "application/octet-stream" },
  ));
  await assertFails(uploadBytes(
    ref(admin, "product-images/103/too-large.jpg"),
    new Uint8Array(5 * 1024 * 1024),
    imageMetadata,
  ));

  await assertFails(deleteObject(ref(bob, repairPath)));
  await assertSucceeds(deleteObject(ref(alice, repairPath)));
  await assertSucceeds(deleteObject(ref(admin, productPath)));

  console.log("Firebase Storage security rules tests: PASS");
} finally {
  await testEnv.clearStorage();
  await testEnv.cleanup();
}
