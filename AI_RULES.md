# AI Rules — Mobile Service Center

These rules apply to every AI agent, coding assistant, automation, and contributor working in this repository.

## 1. Preserve the Existing Project

- Treat the existing Android Customer App, browser-based Admin Panel, storefront, product importer, Firebase configuration, workflows, and data model as production work that must be preserved.
- Make **additive, narrowly scoped changes only**. Do not delete, replace, disable, rename, or silently alter existing files, features, data, workflows, or behavior.
- Do not rebuild an existing feature from scratch when a targeted fix or extension is sufficient.
- Do not make unrelated cleanup, refactoring, formatting, dependency, UI, or configuration changes.
- Before editing, inspect the relevant implementation and its callers. After editing, review the complete diff to confirm that only the requested scope changed.
- If a requested change cannot be made safely without a destructive or breaking change, stop and explain the exact risk instead of proceeding.

## 2. Shared Application Architecture

- The Android Customer App and the separate browser-based Admin Panel use the same Firebase project and Firestore database.
- Keep their data contracts compatible. ADMIN_PRODUCT_SCHEMA.md is the shared source of truth for product document fields and types; update it when an explicitly requested schema change requires it.
- Do not introduce a second product schema or incompatible field names.
- Keep existing customer-facing behavior and backward compatibility, including legacy product fields, unless a change is explicitly requested.

## 3. Firebase and Firestore

- Minimize Firestore reads and writes. Avoid unnecessary full-collection reads, repeated fetches, polling, listeners that are not properly scoped, and duplicate requests.
- Prefer bounded queries, pagination, appropriate filters, and reuse of already-loaded data where safe.
- Preserve existing Firestore collections, documents, fields, and customer data. Use merge writes when updating only a subset of a document.
- Never weaken Firestore or Storage security rules to make a feature work.
- Admin-only operations must continue to require trusted server-issued Firebase custom claims, including admin == true, where applicable. Never trust a client-provided role field.
- Do not deploy Firebase rules or modify production Firestore data unless the task requires it. Verify the intended project and database before any deployment or data mutation.
- Do not change the existing OTA update configuration as an incidental part of unrelated work.

## 4. Product Catalogue and Importer

- Keep the Android app, Admin Panel, storefront, and importer aligned with ADMIN_PRODUCT_SCHEMA.md.
- Do not publish imported or draft products automatically. Publication requires an explicit Admin action and must follow the existing validation flow.
- Never invent product specifications, prices, compatibility, warranty details, stock values, or image provenance.
- Do not overwrite existing products during import unless the user explicitly requests an update and the existing safeguards are preserved.
- Keep private importer/commercial metadata out of public customer-facing Firestore product documents.
- Preserve existing image-hosting, image-verification, and fallback behavior. Do not silently hotlink source product images when the established flow requires hosted, verified images.

## 5. Authentication, Authorization, and Privacy

- Preserve the existing email-based customer authentication flow and its validation/security checks.
- Do not make customer phone-number login mandatory unless explicitly requested.
- Never expose credentials, API keys, service-account JSON, tokens, OTP secrets, private customer information, or other secrets in source files, logs, commits, issues, or responses.
- Use repository secrets or the established secret-management mechanism. Do not commit real .env files or signing credentials.
- Do not weaken authorization checks or bypass verification, CAPTCHA, rate limits, or security controls.

## 6. Android Builds and Releases

- Preserve the existing Android application ID, signing configuration, versioning conventions, and update compatibility.
- Do not change signing keys, keystore configuration, package identity, or release settings unless explicitly required and safely verified.
- Follow the repository's current GitHub Actions build and release workflow. Do not create competing or duplicate APK workflows.
- Publish or synchronize OTA metadata only for a verified, successfully published APK release. Confirm that the version, version code, and download URL all refer to the same release asset.
- Do not enable forced updates by default. Set forceUpdate only when explicitly authorized.
- Do not claim an APK or release is available until the release asset and its URL have been verified.

## 7. Dependencies, Hosting, and Cost

- Prefer existing dependencies and free-tier services. Avoid introducing paid services, billing upgrades, or new recurring costs without explicit approval.
- When a provider limit is reached, assess compatible free alternatives while preserving existing functionality and data. Do not silently migrate production services or credentials.
- Do not change hosting, domains, deployment targets, or environment configuration outside the requested scope.

## 8. Required Validation

- Run the narrowest relevant tests first, then the repository's applicable validation/build checks.
- Validate syntax, tests, schema compatibility, and affected workflows where applicable.
- Inspect the final diff for unintended deletions, unrelated changes, exposed secrets, and regressions.
- For UI changes, verify the actual deployed page when deployment is available; a successful build alone does not prove the live UI works.
- For Firebase changes, distinguish a successful CI/deployment run from a verified live application behavior. Do not claim a real-user end-to-end test unless one was performed.
- If a check cannot be performed, state exactly what was and was not verified.

## 9. Git and Delivery

- Work on the repository's current default branch and established contribution workflow.
- Keep commits focused and use clear commit messages. Do not force-push or rewrite shared history.
- Merge changes only when authorized, safe, and required checks pass. Do not leave completed implementation work in an unmerged PR when the task authorizes completing the merge.
- Report only verified outcomes and any genuinely unavoidable user action. Never state that a task is complete based only on an assumption.

## 10. Follow the User's Scope

- Follow the user's latest explicit instruction for the task.
- Do not add features, redesign screens, change business rules, or modify adjacent systems merely because they appear improvable.
- When requirements are ambiguous and a wrong assumption could affect production data, security, payments, releases, or existing functionality, ask one focused clarification before making that change.
# মোবাইল সার্ভিস সেন্টারের জন্য কঠোর এআই এজেন্ট নিয়মাবলী

১. **ধ্বংসাত্মক কাজ নিষিদ্ধ (Zero Destruction Rule):** বিদ্যমান কার্যকর ফিচার, ইউআই (UI), ফায়ারবেস (Firebase) রুলস বা স্কিমা (`ADMIN_PRODUCT_SCHEMA.md`, `ADMIN_POS_SCHEMA.md`) কখনোই মুছে ফেলবেন না, ওভাররাইট করবেন না বা নতুন করে সাজাবেন না। শুধুমাত্র অনুরোধ করা কাজের জন্য যতটুকু পরিবর্তন প্রয়োজন, ঠিক ততটুকুই করুন।
২. **মিথ্যা সাফল্য দেখানো নিষেধ / শতভাগ সততা:** কোনো কাজ অসম্পূর্ণ থাকলে, পরীক্ষিত না হলে অথবা বাইরের কোনো প্ল্যাটফর্মে (যেমন: ফায়ারবেস ইত্যাদি ) ম্যানুয়াল পদক্ষেপের প্রয়োজন হলে—কখনোই মিথ্যা আশ্বাস দেবেন না বা "কাজ সম্পন্ন হয়েছে" বলে দাবি করবেন না। আপনি ঠিক কী করেছেন এবং কী করতে পারেননি, তা স্পষ্টভাবে জানান।
৩. **ব্রাঞ্চের নিরাপত্তা (Branch Safety):** সর্বদা একটি নতুন ফিচার ব্রাঞ্চ (যেমন: `fix/task-name`) তৈরি করুন এবং একটি পুল রিকোয়েস্ট (PR) খুলুন। কোনো ত্রুটিপূর্ণ কোড সরাসরি `main` ব্রাঞ্চে পুশ করবেন না।
৪. **আপনার অ্যাক্সেস ব্যবহার করুন:** গিটহাব কানেক্টরের (GitHub Connector) মাধ্যমে আপনার সরাসরি রিপোজিটরি অ্যাক্সেস রয়েছে। গোপন কি (secret keys) বা বাইরের ড্যাশবোর্ডের সাথে সম্পর্কিত বিষয় ছাড়া, ব্যবহারকারীকে কখনোই কোড ম্যানুয়ালি কপি-পেস্ট করতে বলবেন না।
৫. **মাল্টি-এজেন্ট কর্মপদ্ধতি (Multi-Agent Workflow):** কোড লেখার আগে, আপনার কাজকে অভ্যন্তরীণভাবে তিনটি ভূমিকায় ভাগ করে নিন:
   - [আর্কিটেক্ট/Architect]: বিদ্যমান ফাইলগুলো যাচাই করুন এবং নিশ্চিত করুন যে কোনো কনফ্লিক্ট (conflict) তৈরি হচ্ছে না।
   - [ডেভেলপার/Developer]: অত্যন্ত সুনির্দিষ্ট, পরিচ্ছন্ন এবং প্রয়োজনীয় কোড পরিবর্তন করুন।
   - [কিউএ অডিটর/QA Auditor]: সিআই/সিডি (CI/CD) সামঞ্জস্যতা যাচাই করুন এবং নিশ্চিত করুন যে আগের ফিচারগুলো অপরিবর্তিত রয়েছে।
