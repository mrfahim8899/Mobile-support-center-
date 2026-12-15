# Mobile Support Centre — Bug Fix Report

এই সংস্করণে ZIP-এর Android source code-এ নিচের পরিবর্তনগুলো করা হয়েছে:

1. AndroidManifest-এ INTERNET permission যোগ করা হয়েছে।
2. ডিফল্ট customer name, phone, email, saved address, cart, wishlist এবং repair order-এর কাল্পনিক নমুনা ডেটা সরানো হয়েছে।
3. Registration-এর সফল ফলাফল ভুল করে error callback-এ পাঠানোর সমস্যা ঠিক করা হয়েছে; verification email পাঠানো ব্যর্থ হলে আলাদা error দেখানো হয়।
4. Profile update Firestore-এ merge করে সংরক্ষণ করা হয়। ইমেইল বদলালে Firebase Authentication-এও update করার চেষ্টা হয়; Firebase-এর recent-login security বাধা দিলে ব্যর্থতার বার্তা দেখায়।
5. Saved address Firestore-এ সংরক্ষণ করা হয়।
6. Cart ও wishlist ব্যবহারকারীর Firestore profile document-এ সংরক্ষণ এবং login-এর পরে load করা হয়।
7. Order Firestore-এর `orders` collection-এ সফলভাবে save হওয়ার পরেই cart clear ও Order Complete screen দেখানো হয়।
8. Repair booking Firestore-এর user subcollection-এ save হয়; cancel status-ও Firestore-এ update হয়; login-এর পরে আগের repair orders load হয়।
9. Sign-in screen-এর Remember Me অপশন email address সংরক্ষণ/মুছে ফেলার কাজ করে; password সংরক্ষণ করে না।
10. Account screen-এর ভুয়া order, review, payment account এবং notification নমুনা সরিয়ে empty/accurate state দেখানো হয়েছে।
11. Checkout ও Repair Booking form-এর কাল্পনিক customer/address prefill সরানো হয়েছে।
12. Product write permission Firestore rules-এ admin custom claim-এ সীমাবদ্ধ করা হয়েছে; user data কেবল সংশ্লিষ্ট user access করতে পারে।
13. App display name `Mobile Support Centre` করা হয়েছে এবং Robolectric test-এর expected name মিলিয়ে দেওয়া হয়েছে।
14. Repair booking ID collision কমাতে UUID-ভিত্তিক ID করা হয়েছে।

## Build / verification status

- Source-level edits completed.
- APK files intentionally excluded from this ZIP.
- Gradle build/test could not run in this environment because Gradle 9.3.1 distribution download failed (`UnknownHostException: services.gradle.org`). Therefore compilation and runtime success are **not yet verified**.
- Deploy `firestore.rules` to the same Firebase project before testing database writes. Admin product writes require a trusted backend to assign the `admin: true` custom claim; do not grant that claim from the client app.
- Product prices remain in their existing numeric values and `$` display because no confirmed BDT price list or conversion basis was supplied.
- Google Sign-In provider/UI was not added as part of this bug-fix pass; Firebase email/password registration, verification, login and password reset code remains present.
