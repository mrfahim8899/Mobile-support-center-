# Mobile Service Center — Separate Browser Admin Panel

This directory is a standalone browser application. It does not replace or rebuild the Android customer app.

## Shared Firebase configuration
The canonical project and database values live in the repository-root `firebase-config.json`. The Android resource and Firebase CLI configuration use the same named Firestore database ID.

## Firebase target
- Project: `gen-lang-client-0403862543`
- Named Firestore database: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2`
- Storage bucket: `gen-lang-client-0403862543.firebasestorage.app`

## Important production limitation
The Firebase JavaScript API `getFirestore(app, databaseId)` is documented as **Public Preview**. Firebase says not to use it in production. The current panel uses it to target the requested named database, but must not be exposed to real customer data in production until the web data layer is migrated to a supported stable server-side integration or Firebase changes the API status.

## Run locally
Run the server from the **repository root**, not from inside this directory, so the panel can load the shared root-level config file:

```bash
python3 -m http.server 8000
``

Then open `http://localhost:8000/admin-panel/`. Do not open the HTML file with `file://`.

## Firebase setup
1. Add the admin panel's hosted domain to Firebase Authentication authorized domains.
2. Enable Email/Password sign-in and create the admin user.
3. Set custom claim `admin: true` using a trusted server with Firebase Admin SDK. Never set claims in browser code.
4. Never commit service-account keys, passwords, or private credentials.
5. Firestore and Storage rules are not deployed by this project change. Deployment requires explicit owner approval because it overwrites the rules currently active in Firebase.

## Included
- Claim-gated email/password sign-in.
- Product add/edit/delete and Storage image upload using `ADMIN_PRODUCT_SCHEMA.md`.
- Orders, transaction IDs, manual payment verification/rejection, and order status updates.
- Customer profile view, repair booking status, reviews and questions moderation.
- Realtime listeners, manual refresh, responsive UI, Bengali/English labels, and browser-local appearance settings.

## Current limitations
- Customer profiles are read-only; repair booking status can be changed by an admin.
- Payment verification is manual. A transaction ID alone is not proof of payment.
- The named-database Web SDK overload is Public Preview; do not use this panel for production customer data yet.
- Live Firebase integration and browser/device end-to-end tests remain unverified.
