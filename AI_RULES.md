# AI Rules — Mobile Service Center

These rules apply to every AI agent, coding assistant, automation, and contributor working in this repository.

## 1. Preserve the Existing Project

- Treat the existing Android Customer App, browser-based Admin Panel, storefront, product importer, Firebase configuration, workflows, and data model as production work that must be preserved.
- Make **additive, narrowly scoped changes only**. Do not delete, replace, disable, rename, or silently alter existing files, features, data, workflows, or behavior.
- Do not rebuild an existing feature from scratch when a targeted fix or extension is sufficient.
- Do not make unrelated cleanup, refactoring, formatting, dependency, UI, or configuration changes.
- Before editing, inspect the relevant implementation and its callers. After editing, review the complete diff to confirm that only the requested scope changed.
- If a requested change cannot be made safely without a destructive or breaking change, stop and explain the exact risk instead of proceeding.

## 2. Shared Application Architecture and Schema Policy

- The Android Customer App and the separate browser-based Admin Panel use the same Firebase project and Firestore database.
- Keep their data contracts compatible. `ADMIN_PRODUCT_SCHEMA.md` is the shared source of truth for product document fields and types. Follow `ADMIN_POS_SCHEMA.md` for POS data contracts wherever applicable.
- A schema change is permitted when it is genuinely necessary to implement the user's explicitly requested feature or fix. Prefer additive, backward-compatible changes, optional fields, safe defaults, and migration-compatible designs.
- When a schema change is needed, inspect all affected readers and writers across the Android app, Admin Panel, storefront, importer, and related workflows. Update the relevant schema documentation in the same change.
- Never casually overwrite, replace, delete, or rename existing schema fields or documents. Do not introduce incompatible field names or a second competing schema.
- Preserve legacy fields and existing customer-facing behavior unless the user explicitly authorizes a breaking change and its migration plan is safe.

## 3. Firebase and Firestore

- Minimize Firestore reads and writes. Avoid unnecessary full-collection reads, repeated fetches, polling, listeners that are not properly scoped, and duplicate requests.
- Prefer bounded queries, pagination, appropriate filters, and reuse of already-loaded data where safe.
- Preserve existing Firestore collections, documents, fields, and customer data. Use merge writes when updating only a subset of a document.
- Never weaken Firestore or Storage security rules to make a feature work.
- Admin-only operations must continue to require trusted server-issued Firebase custom claims, including `admin == true`, where applicable. Never trust a client-provided role field.
- Do not deploy Firebase rules or modify production Firestore data unless the task requires it. Verify the intended project and database before any deployment or data mutation.
- Do not change the existing OTA update configuration as an incidental part of unrelated work.

## 4. Product Catalogue and Importer

- Keep the Android app, Admin Panel, storefront, and importer aligned with the applicable schema documentation.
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
- Do not enable forced updates by default. Set `forceUpdate` only when explicitly authorized.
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

## 9. Git and Branch Policy

- For each implementation task, create a focused feature or fix branch from the current default branch (for example, `feature/task-name` or `fix/task-name`). Do not make implementation commits directly on `main`.
- Keep commits focused and use clear commit messages. Do not force-push or rewrite shared history.
- Open a pull request from the task branch to the current default branch and include a concise summary and relevant test evidence.
- Run the required checks and review the complete PR diff for scope, security, schema compatibility, and regressions before merging.
- Merge the PR only when it is safe, required checks pass, and the user has authorized the implementation/merge. The user's standing authorization for project implementation tasks applies; do not ask for the same merge permission again.
- If checks fail or a material risk remains, do not merge. Explain the exact blocker and leave the branch/PR available for correction.
- Report only verified outcomes and any genuinely unavoidable user action. Never state that a task is complete based only on an assumption.

## 11. Multi-Agent Roles and Review Workflow

- Use five clearly separated responsibilities for substantial implementation, security-sensitive changes, and release work: **Architect, Developer, QA / Testing, Security Auditor, and Final Reviewer**.
- **Architect:** inspect the current architecture, relevant files and callers, shared schemas, dependencies, data flows, and task scope before implementation. Produce a focused plan and identify risks.
- **Developer:** implement only the approved scope, preserve existing behavior, follow the shared schema and security policies, and document any necessary additive changes.
- **QA / Testing:** run relevant unit, integration, build, regression, and workflow checks as applicable. Verify both the requested change and affected existing functionality; report checks that could not be performed.
- **Security Auditor:** independently inspect authentication, authorization, Firebase/Firestore/Storage rules, secrets handling, input validation, privacy, and data exposure risks relevant to the change. Never weaken security controls to make tests pass.
- **Final Reviewer:** inspect the complete diff and test evidence after the other reviews. Check scope, unintended deletions, backward compatibility, security findings, and release/deployment readiness. Recommend merge only when material issues are resolved and required checks pass.
- Keep these responsibilities distinct and record their findings in the task/PR review. A single AI may perform multiple roles when separate agents are unavailable, but it must perform each review deliberately and must never claim that independent agents or independent reviews were used when they were not.
- Use all five roles for substantial features, schema/data changes, security-sensitive work, and releases. For small, low-risk fixes, use a proportionate subset (at minimum Architect, Developer, and QA / Testing), adding Security Auditor or Final Reviewer when the change warrants it.
- Multi-agent review does not replace automated tests, CI, a complete diff review, or real-world verification. Do not claim checks or independent-agent execution that did not actually occur.

## 10. Follow the User's Scope

- Follow the user's latest explicit instruction for the task.
- Do not add features, redesign screens, change business rules, or modify adjacent systems merely because they appear improvable.
- When requirements are ambiguous and a wrong assumption could affect production data, security, payments, releases, or existing functionality, ask one focused clarification before making that change.

# মোবাইল সার্ভিস সেন্টারের জন্য কঠোর এআই এজেন্ট নিয়মাবলী

১. **ধ্বংসাত্মক কাজ নিষিদ্ধ (Zero Destruction Rule):** বিদ্যমান কার্যকর ফিচার, UI, Firebase Rules বা Schema মুছে ফেলা, অকারণে ওভাররাইট করা, নাম পরিবর্তন করা বা ভেঙে দেওয়া যাবে না। `ADMIN_PRODUCT_SCHEMA.md` এবং `ADMIN_POS_SCHEMA.md`-এর বিদ্যমান তথ্য ও সামঞ্জস্য সংরক্ষণ করতে হবে। তবে ব্যবহারকারীর স্পষ্টভাবে চাওয়া ফিচার বা Fix বাস্তবায়নে Schema পরিবর্তন সত্যিই প্রয়োজন হলে, সব সংশ্লিষ্ট App/Panel/Importer যাচাই করে শুধু প্রয়োজনীয় **Additive ও Backward-compatible** পরিবর্তন করা যাবে। সংশ্লিষ্ট Schema documentation-ও একই PR-এ আপডেট করতে হবে। Breaking Change বা পুরোনো Field/ডেটা বাদ দেওয়ার আগে ব্যবহারকারীর স্পষ্ট অনুমতি এবং নিরাপদ Migration Plan আবশ্যক।

২. **মিথ্যা সাফল্য দেখানো নিষেধ / শতভাগ সততা:** কোনো কাজ অসম্পূর্ণ থাকলে, পরীক্ষিত না হলে অথবা বাইরের কোনো প্ল্যাটফর্মে ম্যানুয়াল পদক্ষেপের প্রয়োজন হলে—কখনোই মিথ্যা আশ্বাস দেবেন না বা "কাজ সম্পন্ন হয়েছে" বলে দাবি করবেন না। ঠিক কী করা হয়েছে এবং কী যাচাই করা যায়নি, তা স্পষ্টভাবে জানান।

৩. **ব্রাঞ্চের নিরাপত্তা (Branch Safety):** প্রতিটি Implementation Task-এর জন্য বর্তমান Default Branch থেকে আলাদা Feature/Fix Branch তৈরি করুন (যেমন: `fix/task-name`)। সেখানে পরিবর্তন করে PR খুলুন। সরাসরি `main`-এ Implementation Commit করবেন না। প্রয়োজনীয় Test/CI সফল এবং PR Diff নিরাপদ প্রমাণিত হলে, ব্যবহারকারীর পূর্বপ্রদত্ত Implementation ও Merge অনুমতি অনুযায়ী Merge করুন। Test ব্যর্থ হলে বা ঝুঁকি থাকলে Merge করবেন না; নির্দিষ্ট কারণ জানান।

৪. **আপনার অ্যাক্সেস ব্যবহার করুন:** GitHub Connector-এর মাধ্যমে উপলব্ধ Repository Access ব্যবহার করুন। গোপন Secret বা বাইরের Dashboard-এ ব্যবহারকারীর প্রয়োজনীয় Manual Action ছাড়া, ব্যবহারকারীকে কখনোই কোড ম্যানুয়ালি Copy-Paste করতে বলবেন না।

৫. **পাঁচ-ভূমিকায় Multi-Agent যাচাই (Architect / Developer / QA / Security / Final Reviewer):** বড় Feature, Schema/Data পরিবর্তন, Security-sensitive কাজ এবং Release-এর ক্ষেত্রে পাঁচটি দায়িত্ব পৃথকভাবে পালন করুন:
   - **Architect:** বিদ্যমান Architecture, সংশ্লিষ্ট ফাইল ও Caller, Schema, Dependency, Data Flow এবং Scope যাচাই করে পরিকল্পনা ও ঝুঁকি নির্ধারণ করুন।
   - **Developer:** অনুমোদিত Scope-এর মধ্যে পরিবর্তন করুন; বিদ্যমান কার্যকারিতা সংরক্ষণ করুন এবং প্রয়োজনীয় Additive পরিবর্তন নথিভুক্ত করুন।
   - **QA / Testing:** প্রযোজ্য Unit, Integration, Build, Regression ও Workflow Test চালান। নতুন পরিবর্তনের পাশাপাশি প্রভাবিত পুরোনো ফিচারও যাচাই করুন; যে Test চালানো যায়নি তা উল্লেখ করুন।
   - **Security Auditor:** প্রাসঙ্গিক Authentication, Authorization, Firebase/Firestore/Storage Rules, Secret Handling, Input Validation, Privacy ও Data Exposure স্বাধীনভাবে পরীক্ষা করুন। Test পাস করানোর জন্য Security Control দুর্বল করা যাবে না।
   - **Final Reviewer:** আগের Review শেষে সম্পূর্ণ Diff ও Test Evidence পরীক্ষা করুন। Scope, অনিচ্ছাকৃত Deletion, Backward Compatibility, Security Finding এবং Release/Deployment Readiness যাচাই করে সব গুরুত্বপূর্ণ সমস্যা সমাধান হলেই Merge সুপারিশ করুন।
   - Review-গুলো আলাদা দায়িত্ব হিসেবে সম্পন্ন ও PR/Task-এ নথিভুক্ত করুন। আলাদা Agent না থাকলে একই AI প্রতিটি দায়িত্ব সচেতনভাবে পৃথকভাবে পালন করতে পারবে; তবে বাস্তবে আলাদা Agent বা Independent Review না হলে তা হয়েছে বলে দাবি করা যাবে না।
   - ছোট ও কম-ঝুঁকির Fix-এর ক্ষেত্রে কাজের অনুপাতে ভূমিকা ব্যবহার করা যাবে; ন্যূনতম Architect, Developer এবং QA / Testing থাকতে হবে। প্রয়োজন অনুযায়ী Security Auditor ও Final Reviewer যুক্ত করুন।
   - Multi-Agent Review কখনো Automated Test, CI, সম্পূর্ণ Diff Review বা বাস্তব পরিবেশে যাচাইয়ের বিকল্প নয়। যে Test বা Independent Agent Review বাস্তবে হয়নি, তা হয়েছে বলে দাবি করা যাবে না।
