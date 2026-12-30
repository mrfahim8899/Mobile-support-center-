# Mobile Support Centre — A-to-Z Master Project Blueprint & Recovery Guide

> **Document status:** Updated for the repository state through PR #73 (2026-12-22).  
> **Repository:** https://github.com/mrfahim8899/Mobile-support-center-  
> **Default branch:** `main`  
> **Important:** This guide records repository configuration and known deployment state. A committed file, configured service, or public URL does not by itself prove that every external service is live or that every end-to-end test has passed.

---

## 1. Official business identity

| Field | Official value |
|---|---|
| Business name | Mobile Support Centre |
| Address | S.D Arfa Center, Alhaj Kabir Ahmed Chowdhury Bazar, Pekua Pourashava, Pekua, Cox's Bazar, 1st Floor, Shop #39 |
| WhatsApp / bKash | 01789106501 |
| International WhatsApp format | 8801789106501 |
| Nagad | 01847663254 |
| Business email | mobilesupportcenter00@gmail.com |

Use these values consistently in customer-facing pages, invoices, receipts, store information and business listings. Confirm any payment account or address change with the owner before publishing.

## 2. Project architecture and source of truth

This repository contains two separate customer-facing/admin surfaces sharing one Firebase project:

- **Customer Android App:** `app/`
- **Browser-based Web Admin Panel and Web Store:** `admin-panel/`

The Admin Panel is not an Android app screen. Admin-only changes should stay inside `admin-panel/` unless a task explicitly requires shared configuration or Android changes.

Important shared files:

- `ADMIN_PRODUCT_SCHEMA.md` — canonical product field contract for Android and Admin Panel.
- `firebase-config.json` — canonical shared Firebase project/database configuration.
- `firestore.rules`, `storage.rules` — repository copies of security rules; publishing them to Firebase is a separate action.
- `functions/` — Firebase callable Functions and trusted Admin claim helper.
- `cloudflare-worker/worker.js` — Telegram notification relay source.
- `.github/workflows/build.yml` — validation workflow and manually triggered debug APK build.

Firebase identifiers:

- Project ID: `gen-lang-client-0403862543`
- Named Firestore database: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2`
- Storage bucket: `gen-lang-client-0403862543.firebasestorage.app`

Do not change collection names, document paths or shared product field names casually. Review `ADMIN_PRODUCT_SCHEMA.md` before changing product data structures.

## 3. Live website links and repository backups

### Vercel production URLs

- Web Store: https://mobile-service-center-admin-panel.vercel.app/store.html
- QR Landing Page / App download landing page: https://mobile-service-center-admin-panel.vercel.app/app.html
- Web Admin Panel: https://mobile-service-center-admin-panel.vercel.app/
- Admin entry file: https://mobile-service-center-admin-panel.vercel.app/index.html
- Admin PWA manifest: https://mobile-service-center-admin-panel.vercel.app/admin-manifest.json
- Store PWA manifest: https://mobile-service-center-admin-panel.vercel.app/manifest.json

### GitHub Pages URLs

- Web Store: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/store.html
- QR Landing Page: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/app.html
- Web Admin Panel: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/
- Admin entry file: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/index.html
- Admin PWA manifest: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/admin-manifest.json
- Store PWA manifest: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/manifest.json

### Source and release URLs

- GitHub repository: https://github.com/mrfahim8899/Mobile-support-center-
- Main branch: https://github.com/mrfahim8899/Mobile-support-center-/tree/main
- Official Release v1.0.0: https://github.com/mrfahim8899/Mobile-support-center-/releases/tag/v1.0.0
- Actions workflows: https://github.com/mrfahim8899/Mobile-support-center-/actions
- Blueprint source: https://github.com/mrfahim8899/Mobile-support-center-/blob/main/PROJECT_BLUEPRINT.md
- Blueprint raw download: https://raw.githubusercontent.com/mrfahim8899/Mobile-support-center-/main/PROJECT_BLUEPRINT.md
- Full source ZIP (main branch): https://github.com/mrfahim8899/Mobile-support-center-/archive/refs/heads/main.zip

### APK storage link

**Google Drive APK folder URL was not present in the repository files or the supplied project context at the time this guide was prepared.** Do not invent or publish a Drive URL. Add the owner's actual Drive folder URL here after confirming its sharing permissions.

The v1.0.0 GitHub Release was checked on 2026-12-22: its `assets` array was empty. No `app-debug.apk` was attached at that time. The owner must upload the APK asset or provide a verified Drive folder link.

## 4. Web Store and PWA features

The current `admin-panel/store.html` source includes or is intended to provide:

1. Product catalogue, product search and product detail presentation backed by the shared Firebase data model.
2. Cart and checkout flow with payment selection/instructions.
3. Payment methods presented in the project: bKash, Nagad, Rocket and Cash on Delivery. A displayed payment method is not proof of an active merchant gateway or automatic payment verification.
4. Premium Order Confirmation Receipt modal.
5. WhatsApp receipt sharing addressed to the business WhatsApp number in international format: `8801789106501`.
6. “আমার অর্ডারসমূহ (My Orders)” order lookup/tracking. The latest PR #70 update adds phone matching using the last 11 digits and Order ID matching, and improves modal text contrast.
7. Live Repair Status Tracker presentation.
8. Bengali / English language switch.
9. Customer repair booking and order flows.
10. Store SEO metadata and LocalBusiness structured data.

PWA configuration:

- Store manifest: `admin-panel/manifest.json` — `id: ./store.html`, `name: Mobile Support Centre Store`, `short_name: MSC Store`, `start_url: ./store.html`, `scope: ./store.html`.
- Admin manifest: `admin-panel/admin-manifest.json` — `id: ./index.html`, `name: MSC Admin Panel`, `short_name: MSC Admin`, `start_url: ./index.html`, `scope: ./index.html`.
- Both manifests use the shop's existing `./logo.png` icon; the Admin and Store identities are deliberately distinct so Chromium-based browsers can identify them separately.
- `store.html` references the Store manifest; `index.html` references the Admin manifest. Both use the shared service worker source `admin-panel/store-sw.js` because the pages share the `/admin-panel/` service-worker registration path. The worker has separate document fallbacks for Store and Admin.
- `app.html` also uses the existing logo for page identity.
- PWA manifest identity and JSON structure were checked in PR #73. Real-device install/uninstall/reinstall behaviour and production cache refresh still require a browser test.
- Service worker source: `admin-panel/store-sw.js`.

A browser may cache an older service worker or icon. After a deployment, test in a private browser session and clear the site's cached data if an old version persists.

## 5. QR Landing Page

The QR destination is the stable `app.html` page. It presents the Mobile Support Centre identity and routes visitors to the available customer web experience / APK download destination configured in that page.

- Vercel: https://mobile-service-center-admin-panel.vercel.app/app.html
- GitHub Pages: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/app.html

Keep printed QR codes pointed to a stable landing page rather than a temporary APK file URL. If the APK storage provider changes, update the landing page destination without reprinting the QR code.

## 6. Web Admin Panel

The separate browser Admin Panel is served from `admin-panel/index.html`.

Current documented capabilities include:

- Dashboard overview and collection counts.
- Product add, edit and delete.
- Product image upload.
- Orders, customer details, payment transaction references and manual verification/rejection.
- Order status management.
- Repair booking status management.
- Customer profile viewing.
- Reviews and questions moderation.
- Bengali/English labels and browser-local appearance preferences.
- Admin-claim-gated access.

**Admin access requirement:** Firebase Authentication account must have the trusted custom claim `admin: true`. Being signed in with an ordinary customer account is not sufficient.

Admin Panel data refresh is documented as polling at 12-second intervals, not push-based Firestore realtime listeners. Do not describe that polling as instantaneous realtime delivery.

## 7. Order receipt, My Orders and repair tracking

### Receipt sharing

The Store receipt modal provides an order summary and WhatsApp share action. The target business number is `8801789106501`. Check the actual message preview and the recipient before sending customer data. Do not send private customer details to a group or unintended recipient.

### My Orders

PR #70 updated `admin-panel/store.html` to:

- Improve contrast and readability in the My Orders modal.
- Search using phone number or Order ID.
- Normalize phone numbers to digits and compare the last 11 digits.
- Check supported phone fields including `customerPhone`, `phone`, `customer.phone` and `shippingAddress.phone`.
- Avoid duplicate modal title presentation.

A successful UI search does not guarantee that every historical order contains a supported phone field. Verify against actual test records before relying on the lookup for a customer case.

### Repair status

The Store includes a Live Repair Status Tracker experience. The Android app's repair booking records are stored under the authenticated user's Firestore path and status changes are reflected from the corresponding records when the required Firebase services/rules are deployed.

## 8. Admin notifications and Telegram Worker

The repository contains `cloudflare-worker/worker.js`, a Telegram notification relay for order and repair events.

Expected Worker deployment name supplied for this project: `msc-telegram-alert`.

Security requirements:

- Configure `BOT_TOKEN` and `CHAT_ID` as **Cloudflare Worker Secrets**.
- Never paste bot tokens, chat IDs, API credentials or customer secrets into source code, public GitHub files, screenshots or this guide.
- Do not create a public `.env` containing secret values.
- The Worker source checks allowed origins, accepts POST requests, validates order/repair payloads and applies basic request throttling.
- The Worker code alone does not prove that the Cloudflare deployment is active or that Telegram delivery succeeds.

Admin browser sound/notification behaviour depends on browser permission, tab state, device settings and the deployed site code. Test notification permission and actual delivery in the target browser. Browsers may block autoplay sound until the user interacts with the page.

Recovery steps for the Worker:

1. Sign in to the Cloudflare account that owns the Worker.
2. Open Workers & Pages and select `msc-telegram-alert`.
3. Confirm the deployed script corresponds to `cloudflare-worker/worker.js`.
4. Add/update `BOT_TOKEN` and `CHAT_ID` under Worker Settings → Variables and Secrets, as encrypted secrets.
5. Deploy the Worker.
6. Confirm the Worker URL and ensure the Store/Admin Panel call sites use that exact URL.
7. Test with a controlled non-customer test payload. Confirm Telegram delivery without exposing credentials.
8. If a token is compromised, revoke/regenerate it through Telegram's bot management flow and update the Cloudflare secret immediately.

The exact Worker URL is intentionally not embedded in this document; retrieve it from Cloudflare Workers & Pages and set it in Admin Panel → App Control & Store Settings → Telegram Order & Repair Alerts. The Admin UI stores only the public HTTPS Worker URL in `app_config/store_settings.notifications.telegramWorkerUrl`; it does not store the bot token or chat ID.

Worker implementation notes from the committed source: it allows browser origins `https://mobile-service-center-admin-panel.vercel.app` and `https://mrfahim8899.github.io`, accepts POST/OPTIONS, limits request bodies to 12 KB, validates order/repair fields and sends Telegram `sendMessage` requests. Its in-memory per-IP cooldown is best-effort and may reset across isolates. CORS/Origin checks are not authentication: a non-browser caller can spoof Origin, so the Worker URL is public and should not be treated as a private credential. Do not put sensitive secrets or unnecessary customer data in notifications.

## 9. SEO, sitemaps and Google Business Profile

Repository SEO files:

- `admin-panel/robots.txt`
- `admin-panel/sitemap.xml`
- `admin-panel/sitemap-github.xml`
- SEO metadata and LocalBusiness structured data in the Store and QR page source.

Vercel sitemap: https://mobile-service-center-admin-panel.vercel.app/sitemap.xml  
GitHub Pages sitemap: https://mrfahim8899.github.io/Mobile-support-center-/admin-panel/sitemap-github.xml  
Robots file: https://mobile-service-center-admin-panel.vercel.app/robots.txt

Google Search Console recovery/checklist:

1. Sign in to the Google account that owns the Search Console property.
2. Select the correct Vercel domain or URL-prefix property.
3. Re-verify ownership if Search Console reports verification missing. The repository contains a Google verification HTML file under `admin-panel/`; confirm the exact file name and deployed URL in the property before relying on it.
4. Submit the Vercel sitemap URL above.
5. If maintaining the GitHub Pages property separately, submit its sitemap URL to that property.
6. Inspect `/robots.txt` and sitemap fetch status in Search Console.
7. Use URL Inspection for the Store and QR Landing Page and request indexing if appropriate.
8. Recheck sitemap read status and discovered URLs later. Submission is not a guarantee of indexing or ranking.

**Historical note:** a prior Search Console screen showed a sitemap fetch problem. The current repository contains sitemap files, but successful live fetching/indexing must be confirmed inside the Search Console account.

Google Business Profile:

- Sign in with the Google account that owns the business profile.
- Confirm the exact business name, address, phone, category, opening hours and map pin.
- Complete any Google verification request.
- Add the live Store URL and current business photos/logo.
- Check ownership and public visibility while signed out.

The existence of LocalBusiness structured data in the website does not prove that a Google Business Profile is verified or active. Confirm the profile directly in Google Business Profile.

## 10. Android customer app data and capabilities

The Android customer app is maintained separately under `app/`. Repository notes document:

- Firebase-backed product loading.
- Authenticated cart persistence.
- Wishlist persistence.
- Checkout orders and customer order history.
- Repair booking persistence and status updates.
- Saved addresses and profile data.
- Product reviews and questions.
- DataStore persistence for language and theme preferences.
- Payment selection for bKash, Nagad, Rocket and Cash on Delivery.

Important limitations recorded in the repository's release/update notes:

- Payment gateway settlement and automatic server-side verification are not established merely by showing payment instructions or collecting a transaction ID. Merchant gateway credentials and callback/webhook integration are separate requirements.
- Push notifications are not established by an in-app notifications screen or Telegram alerts.
- Rocket availability depends on a valid merchant number and setup.
- A release-signed APK requires the owner's secure release keystore and signing credentials. Do not treat a debug APK as a Play Store release build.
- The repository notes record that a complete Android Gradle build and runtime/Firebase live test were not verified in the earlier source-fix environment because the Gradle distribution could not be downloaded there. Run the current GitHub Actions workflow to establish the current build result.

## 11. Firebase security and recovery

### Admin custom claim

Use only the trusted helper script in `functions/scripts/set-admin-claim.mjs`.

1. Firebase Console → Authentication → Users.
2. Find the intended administrator and copy the exact UID.
3. On a trusted machine, authenticate Google Application Default Credentials with permission to manage Firebase Authentication.
4. From the repository root, run:

   ```bash
   node functions/scripts/set-admin-claim.mjs FIREBASE_AUTH_UID
   ```

5. Confirm the script reports success for the intended account.
6. Sign out of the Admin Panel and sign in again to refresh the ID token.

Never set `admin: true` from browser JavaScript or the customer app. Never share a service-account key.

### Rules and exact recovery commands

- Firebase project: `gen-lang-client-0403862543`.
- Named Firestore database: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2` (configured in `firebase.json`).
- Firestore rules source: `firestore.rules`; Storage rules source: `storage.rules`.
- The committed Firestore rules make product catalogue and selected configuration/reviews public-readable, restrict product/config writes and moderation to `request.auth.token.admin == true`, and enforce customer ownership for cart, order and repair records. Payment submission rules currently allow Cash on Delivery or bKash/Nagad pending-verification submissions; do not assume Rocket is enabled by these rules without reviewing the current file.
- Storage rules allow public reads of product images, admin-only product-image writes (image content type, under 5 MB), and owner/admin access to repair photos (under 5 MB).

### Customer app remote store settings

The Admin Panel → App Control & Store Settings writes the shared Firestore document `app_config/store_settings`. Its nested `store` map is read by the Android customer app for the store name, owner name, business email, address, helpline phone, WhatsApp number, Google Maps URL, and opening hours. Current supported keys are `name`, `ownerName`, `email`, `address`, `phone`, `whatsapp`, `mapsUrl`, and `openingHours` (all strings). The Android app uses the approved public business details in `ShopInfo.kt` only as backward-compatible defaults when a field is missing or blank. Keep these fields optional for older documents and update the Android reader and Admin Panel writer together when extending this map. Customer personal profile fields remain separate under `users/{uid}` and must never be overwritten by store settings.
- A rules file committed to GitHub is not automatically the live Firebase ruleset. Confirm the target project and database before deploying; do not deploy blindly.

Recovery procedure (trusted terminal, Firebase CLI installed and authenticated):

1. From the repository root, run `firebase projects:list` and confirm the intended project is available.
2. Run the local Firestore/Storage emulator tests first: `npm install --prefix tests`, then `npm install --global firebase-tools`, then `firebase --config firebase-emulator.json emulators:exec --only firestore,storage --project demo-mobile-service-center "npm --prefix tests test"`.
3. After reviewing the rules and getting the owner's approval to publish, deploy Firestore rules: `firebase deploy --only firestore --project gen-lang-client-0403862543`.
4. Deploy Storage rules separately: `firebase deploy --only storage --project gen-lang-client-0403862543`.
5. In Firebase Console, confirm the deployed rules under the correct named Firestore database and Storage bucket. Keep a copy of the last known-good rules in the repository.

Never loosen customer ownership checks to make Admin access work. A deploy command changes live security policy; do not run it as part of a documentation-only backup task.

### Cloud Functions and email OTP

The Admin guide documents callable Functions for registration OTP/account workflows. Configure EmailJS public identifiers and private secrets only in the appropriate environment/secret store. Keep `OTP_HASH_SECRET` private.

The repository guide records that Cloud Functions deployment may require the Firebase Blaze billing plan. Do not enable billing without the owner's explicit decision. If deployment is blocked by billing, report that limitation rather than claiming OTP backend deployment succeeded.

## 12. GitHub Actions and APK build

Workflow file: `.github/workflows/build.yml`

- Push and pull request events run validation steps.
- The debug APK build and artifact upload are guarded by `workflow_dispatch` (manual run); push/PR events run validation and unit tests but do not assemble/upload the APK.
- To build manually: GitHub repository → Actions → “Build and Validate Mobile Service Center” → Run workflow → select `main` → Run.
- Current workflow uses Java 25 for initial validation/Functions work, then switches to Java 17 for Android Gradle unit tests and the debug APK build.
- Wait for every job to finish. A green syntax check alone is not a successful Android build.
- If the workflow uploads the artifact, open the completed run and download `MobileServiceCenter_Debug_APK`.
- The expected APK inside the artifact is `app-debug.apk`.
- Do not publish the Android app automatically. Upload a debug APK to the GitHub Release only if the owner intentionally chooses that distribution method.

Workflow URL: https://github.com/mrfahim8899/Mobile-support-center-/actions/workflows/build.yml

## 13. GitHub Release v1.0.0 and APK upload

Release page: https://github.com/mrfahim8899/Mobile-support-center-/releases/tag/v1.0.0

Verified through the GitHub Releases API on 2026-12-22 after PR #73: the Release exists and currently has **zero uploaded assets**. The release page is a release/download page, but no APK file is available there until an asset is uploaded.

To attach the APK:

1. Build and download the APK artifact from the successful manual GitHub Actions run, or use the owner's verified local APK.
2. Open the v1.0.0 Release page.
3. Choose Edit release.
4. Upload `app-debug.apk` in the Attach binaries area.
5. Save/update the Release.
6. Reopen the Release page and confirm the APK appears in the Assets list.
7. Test the downloaded APK on a suitable Android device before sharing it with customers.

Do not share the Release as an APK download destination until the APK asset is visibly listed there.

## 14. Recovery playbook — restore the project from zero

### A. Recover repository access

1. Sign in to the GitHub owner account.
2. Open the repository URL in Section 3.
3. Confirm repository visibility, default branch `main`, and recent commits.
4. Review open pull requests and Actions failures before merging anything.
5. Clone the repository or download a ZIP for a local backup.
6. Never commit passwords, API tokens, private keys or customer exports.

### B. Restore Vercel website

1. Sign in to the Vercel account that owns the project.
2. Open the project `mobile-service-center-admin-panel`.
3. Confirm the GitHub repository connection and production branch `main`.
4. Confirm the Root Directory is `admin-panel`.
5. Confirm the production domain `mobile-service-center-admin-panel.vercel.app`.
6. Redeploy the latest intended commit.
7. Open the Store, QR Landing Page and Admin Panel links in a private browser window.

### C. Restore GitHub Pages backup

1. GitHub repository → Settings → Pages.
2. Confirm Pages is enabled for the intended branch/folder publishing source.
3. Wait for deployment and check the Store, QR page and Admin Panel URLs.
4. If the project is configured with a custom domain in future, confirm DNS and HTTPS before sharing.

### D. Restore Firebase

1. Sign in to the correct Google account and open Firebase project `gen-lang-client-0403862543`.
2. Confirm Authentication providers and authorized domains.
3. Confirm the named Firestore database and Storage bucket.
4. Review and test repository rules before publishing them.
5. Restore the intended Admin account and custom claim using Section 11.
6. Configure Functions secrets and EmailJS settings only if the owner has approved the required billing and deployment.
7. Check products, orders and repairs in the correct database. Do not seed or delete production data during recovery tests.

### E. Restore Cloudflare Telegram alerts

Follow Section 8. Recreate the Worker only if it is missing, keep both Telegram values as encrypted secrets, deploy, then test with a controlled payload.

### F. Restore Google Search Console and Business Profile

Follow Section 9. Verify ownership, submit the current sitemap and confirm the Business Profile's address/contact details. Do not assume prior verification survived an account recovery.

### G. Restore APK distribution

1. Run the manual GitHub Actions build.
2. Confirm the entire workflow passed, including Android tests and APK build.
3. Download the artifact and test-install it.
4. Upload to GitHub Release or the owner's verified Google Drive folder.
5. Confirm public download access using a signed-out browser.
6. Update the QR Landing Page only if the APK destination changed.

### H. Final smoke test

- Open Store and QR page on mobile and desktop.
- Check logo, PWA install prompt, language switch and links.
- Test a controlled order and repair booking only in a test environment.
- Verify Admin login with the correct custom claim.
- Check order/repair visibility and notification delivery.
- Check My Orders using a test phone number and test Order ID.
- Verify receipt text and WhatsApp destination without sending unintended customer information.
- Confirm Search Console sitemap fetch.
- Download and install the APK from the actual shared destination.

## 15. Change history and PR milestones

This guide records the project's known milestones through PR #73:

- PR #55 — Admin Panel JavaScript syntax fix.
- PR #56 — Web Store/PWA work.
- PR #57 — premium Web Store / QR page UI.
- PR #58 — launcher logo.
- PR #59 — repair tracker and review showcase.
- PR #60 — Bengali/English toggle.
- PR #61 — SEO updates.
- PR #62 — Google Search Console verification file.
- PR #63 — GitHub Pages sitemap.
- PR #64 — bilingual APK download calls-to-action.
- PR #65 — Admin order/repair alerts.
- PR #66 — Cloudflare Worker Telegram integration.
- PR #67 — receipt modal and My Orders.
- PR #68 — WhatsApp receipt link update.
- PR #69 — PWA logo and WhatsApp receipt refinements.
- PR #70 — My Orders modal contrast and phone/Order ID search improvements.
- PR #71 — A-to-Z Master Blueprint and recovery guide.
- PR #72 — Admin Panel PWA manifest and registration; shared service worker with separate page fallbacks.
- PR #73 — distinct MSC Store and MSC Admin PWA IDs/scopes.

For the full code and exact merged commit history, use the repository's Pull Requests and Commits pages rather than relying only on this summary.

## 16. Known external dependencies / not-yet-proven items

Do not mark the project fully live-tested solely because the source files exist. The following require direct account/device verification:

- GitHub Release APK asset upload (empty at last check).
- Google Drive APK folder URL and sharing permissions (not supplied/verified; add the owner's actual folder URL after confirming access).
- Cloudflare Worker deployed URL and secret configuration (the source and setup guide exist; deployment/secrets/delivery must be confirmed in Cloudflare).
- Telegram delivery test.
- Google Business Profile ownership/verification/public visibility.
- Google Search Console sitemap fetch/indexing status.
- Firebase live rules deployment and Admin custom claim state.
- Cloud Functions/OTP deployment and billing eligibility.
- Rocket merchant number and payment gateway settlement integration.
- Android full build, install and real-device runtime test.
- MSC Store and MSC Admin separate PWA installation behaviour on a real Android Chrome device after deployment/cache refresh.
- Customer/Admin end-to-end tests against the production Firebase project.

---

**Maintenance rule:** Update this blueprint whenever a production URL, Firebase identifier, schema, Worker deployment, payment configuration, release asset or recovery step changes. Never store secrets or private customer data in this file.
