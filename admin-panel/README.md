# Mobile Service Center — Separate Browser Admin Panel

This directory is a standalone browser application. It does not replace or rebuild the Android customer app.

## Shared Firebase configuration
The canonical project and database values live in the repository-root `firebase-config.json`. The public copy at `admin-panel/firebase-config.json` is checked by CI to ensure it remains identical. The Android resource and Firebase CLI configuration use the same named Firestore database ID.

## Firebase target
- Project: `gen-lang-client-0403862543`
- Named Firestore database: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2`
- Storage bucket: `gen-lang-client-0403862543.firebasestorage.app`

## Firestore data access
The panel uses the stable Firestore REST API with the signed-in Firebase Authentication ID token. It targets the configured named database without using the JavaScript SDK's Public Preview named-database overload. Data tables refresh every 12 seconds and can also be refreshed manually; they are not push-based listeners.

## Hosting
The repository config serves `admin-panel/` as the Firebase Hosting public directory. After adding the deployed `PROJECT_ID.web.app` domain to Firebase Authentication authorized domains, deploy the website with `firebase deploy --only hosting --project gen-lang-client-0403862543`. This deployment is separate from Functions and Firestore/Storage Rules.

## Run locally
Run a local static server from the repository root:

```bash
python3 -m http.server 8000
``

Then open `http://localhost:8000/admin-panel/`. Do not open the HTML file with `file://`.

## Firebase setup
1. Add the admin panel's hosted domain to Firebase Authentication authorized domains.
2. Enable Email/Password sign-in and create the admin user.
3. Create the admin login user in Firebase Authentication → Users, then copy its UID. From a trusted machine with Google Cloud CLI access, run `gcloud auth application-default login`, then `node functions/scripts/set-admin-claim.mjs FIREBASE_AUTH_UID`. The helper preserves existing custom claims and sets `admin: true`; never set claims in browser code. The admin user must sign out and sign in again after the claim is added.
4. Copy `functions/.env.example` to `functions/.env`; enter the EmailJS Public Key from EmailJS Account → API Keys (the service and template IDs are already prefilled), then set the secret with `firebase functions:secrets:set OTP_HASH_SECRET`.
5. Ensure the Functions runtime service account has `roles/datastore.user` on the project and permission to delete objects in the configured Storage bucket (for example, `roles/storage.objectAdmin`). The Functions code uses the stable Firestore REST API for the named database.
6. Install Functions dependencies with `cd functions && npm install && npm run build`.
7. Deploy callable functions only when ready: `firebase deploy --only functions`. Cloud Functions deployment requires the Firebase project to use the Blaze billing plan.
8. Never commit service-account keys, passwords, or private credentials.
9. Firestore and Storage rules in this repository are not deployed automatically. Publish them separately only after reviewing the final rules.

## Included
- Claim-gated email/password sign-in.
- Product add/edit/delete and Storage image upload using `ADMIN_PRODUCT_SCHEMA.md`.
- Orders, transaction IDs, manual payment verification/rejection, and order status updates.
- Customer profile view, repair booking status, reviews and questions moderation.
- 12-second data refresh, manual refresh, responsive UI, Bengali/English labels, and browser-local appearance settings.

## Current limitations
- Customer profiles are read-only; repair booking status can be changed by an admin.
- Payment verification is manual. A transaction ID alone is not proof of payment.
- Admin data refreshes by polling every 12 seconds rather than push-based realtime listeners.
- Callable Functions must be configured and deployed before secure OTP registration and account deletion work.
- Live Firebase integration and browser/device end-to-end tests remain unverified.
