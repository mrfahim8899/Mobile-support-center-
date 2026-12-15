# Mobile Service Center — Branding & Motion Update

## Applied
- Centralized the supplied shop/app details in `app/src/main/java/com/example/data/ShopInfo.kt`.
- Updated the Android app label and project metadata to **Mobile Service Center**.
- Added the INTERNET permission required for network-backed Firebase/image access.
- Reused the existing project logo asset on the splash, sign-in, and top app bar; no replacement logo was generated.
- Added a short animated branded splash with a restrained scale/3D tilt reveal.
- Added animated screen transitions and light product-card press/tilt feedback.
- Applied a consistent teal/navy premium color palette and disabled dynamic colors so branding remains consistent across devices.
- Added shop/owner/contact/payment details to Contact, Account/Profile, Checkout, and the Home footer.
- Updated checkout payment choices to bKash, Nagad, and Cash on Delivery; made the TrxID field editable.
- Removed placeholder customer details from the checkout form.
- Updated the app-name Robolectric expectation.

## Verification status
- ZIP integrity is checked after packaging.
- Kotlin source was checked for parser-level syntax errors; none were reported.
- A full Android Gradle build and device/runtime verification could not be completed in this environment because the Gradle distribution was not cached and network access to `services.gradle.org` was unavailable.
- The existing logo artwork itself contains the word **TECHFIX**. It was retained as requested rather than redrawn; if the public-facing logo should say “Mobile Service Center”, a matching replacement logo asset is needed.


## Logo Update
ব্যবহারকারীর সরবরাহ করা Mobile Support Centre লোগোটি বিদ্যমান drawable logo এবং সব density-র launcher icon-এ বসানো হয়েছে। Compose screen ও adaptive launcher icon-এর বিদ্যমান resource reference অপরিবর্তিত রাখা হয়েছে।


## Email OTP Registration Update
- Register tab-এ Email Verification Code field এবং Send Code / Resend Code button যোগ করা হয়েছে।
- EmailJS নির্দিষ্ট service/template/public key দিয়ে ৬ সংখ্যার OTP পাঠায়।
- OTP app memory-তে রাখা হয় এবং ৫ মিনিট পর অকার্যকর হয়; resend button-এ ৬০ সেকেন্ড cooldown থাকে।
- OTP সঠিক ও মেয়াদের মধ্যে না থাকলে Firebase account creation শুরু হয় না।
- OTP সফল হলে Firebase Authentication account তৈরি, Firestore profile save এবং সরাসরি Home screen-এ প্রবেশ করানো হয়।
- এই ফিচারটি Android client-side implementation; production-grade abuse protection-এর জন্য server-side OTP verification ও rate limiting প্রয়োজন।
