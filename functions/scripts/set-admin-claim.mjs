import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const uid = process.argv[2]?.trim();
if (!uid) {
  console.error("Usage: node functions/scripts/set-admin-claim.mjs FIREBASE_AUTH_UID");
  process.exit(1);
}

const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || "gen-lang-client-0403862543";
initializeApp({ credential: applicationDefault(), projectId });

try {
  const auth = getAuth();
  const user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, {
    ...(user.customClaims || {}),
    admin: true,
  });
  console.log("Admin claim set for " + user.email + " (" + uid + ").");
  console.log("The user must sign out and sign in again to refresh the ID token.");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
