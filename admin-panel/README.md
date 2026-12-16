# Mobile Service Center — Separate Browser Admin Panel

This directory is a standalone browser application and does not replace or modify the Android customer app UI.

## Shared Firebase configuration\nThe canonical project/database values live in the repository-root `firebase-config.json`. The Android resource and Firebase CLI configuration mirror its database ID; the PR CI checks that these values stay in sync.\n\n## Firebase target
- Project: `gen-lang-client-0403862543`
- Named Firestore database: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2`
- Storage bucket: `gen-lang-client-0403862543.firebasestorage.app`

## Important production limitation
The Firebase JavaScript API `getFirestore(app, databaseId)` is currently documented as **Public Preview** and Firebase explicitly says not to use it in production. This panel uses the requested API for integration testing only. Do not publish it for real customer data until Firebase changes that status or the web data layer is migrated to a supported server/REST integration.

## Setup
1. Serve this directory from a local web server; do not open via `file://`.
2. Add the web app domain to Firebase Authentication authorized domains.
3. Enable Email/Password sign-in and create an admin user.
4. Set custom claim `admin: true` from a trusted server using Firebase Admin SDK. Never set claims in browser code.
5. Do not put service-account keys, passwords or private credentials in this repository.
6. Deploy Firestore/Storage rules only after review and explicit owner approval.

## Included
- Claim-gated email/password sign-in.
- Product add/edit/delete and Storage image upload using the documented Product Schema fields.
- Orders list, Transaction ID display, manual Verified/Rejected payment workflow and order status updates.
- Customer profile view, repair booking view, reviews/questions moderation.
- Realtime listeners, manual refresh, responsive glass UI, Bengali/English labels and browser-local appearance settings.

## Current limitations
- Customer profiles and repair bookings are currently displayed read-only.
- Payment verification remains manual; a Transaction ID alone is not proof of payment.
- No Firebase rules deployment is performed by this repository change.
- Live Firebase integration and browser/device end-to-end tests are not yet verified.
