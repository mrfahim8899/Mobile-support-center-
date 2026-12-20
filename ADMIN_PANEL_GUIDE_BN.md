# Mobile Service Center — Admin Panel ব্যবহার নির্দেশিকা

এই নির্দেশিকা `admin-panel/`-এর বর্তমান Browser-based Admin Panel এবং একই Firebase/Firestore প্রকল্পের জন্য।

## 1. Admin Panel খুলুন

Production URL: https://mobile-service-center-admin-panel.vercel.app

Admin Panel-এ লগইন করতে Firebase Authentication-এর একটি Email/Password account এবং সেই account-এর Firebase custom claim `admin: true` থাকতে হবে। শুধু Gmail account থাকা বা সাধারণ customer হিসেবে লগইন করতে পারা Admin access দেয় না।

## 2. Admin access (admin == true) সেট করা

এই কাজটি কেবল প্রকল্পের মালিক/বিশ্বস্ত operator করবেন।

1. Firebase Console → Authentication → Users থেকে নির্দিষ্ট admin account-এর UID কপি করুন।
2. নিরাপদ কম্পিউটারে repository clone করে `functions` dependency install করুন।
3. Google Cloud/Firebase Admin SDK-এর জন্য Application Default Credentials সেট করুন। Credential JSON বা private key কখনো GitHub-এ commit করবেন না।
4. Repository root থেকে চালান:

   ```bash
   node functions/scripts/set-admin-claim.mjs YOUR_FIREBASE_AUTH_UID
   ```

5. Script সফল হলে ঐ ব্যবহারকারীকে Admin Panel থেকে Sign out করে আবার Sign in করতে হবে; এতে নতুন ID token-এ claim আসবে।

Script বিদ্যমান custom claims রেখে শুধু `admin: true` যোগ করে। UID নিশ্চিত না হয়ে অন্য account-এ চালাবেন না। Admin claim সরাতে Firebase Admin SDK দিয়ে সংশ্লিষ্ট account-এর custom claims আলাদাভাবে update করতে হবে।

## 3. Dashboard ও ডেটা

Dashboard-এ Products, Orders, Customers, Repairs, Reviews এবং Questions-এর সংখ্যা ও সাম্প্রতিক অর্ডার দেখা যায়। Firestore read diagnostics-এ প্রতিটি collection-এর read success বা error দেখা যায়।

বর্তমান Firebase project: `gen-lang-client-0403862543`

Firestore database ID: `ai-studio-android-remixrem-b3dd7d0d-c03d-4f9e-97a4-96d9ffbe7aa2`

ডেটা refresh করতে Refresh চাপুন। Panel স্বয়ংক্রিয়ভাবে নির্দিষ্ট বিরতিতে তালিকা পুনরায় পড়ে।

## 4. Products পরিচালনা

Products → Add product থেকে নতুন পণ্য যোগ করুন। Name, Category ও Price আবশ্যক। Brand, Model/SKU, Warranty, Original price, Type, Badge, Colors, Description এবং Specifications ঐচ্ছিক।

- Specifications: প্রতি লাইনে `key=value` লিখুন।
- Product image: image file, 5 MB-এর কম।
- Edit: পণ্যের তথ্য পরিবর্তন করে Save product চাপুন।
- Delete: নিশ্চিতকরণ dialog-এ সম্মতি দিলে Firestore product document মুছে যায়।

পণ্যের document ID numeric product ID-এর সঙ্গে মেলে। Android app `products/{productId}` থেকে একই schema পড়ে। Field-এর নাম বা type পরিবর্তন করার আগে `ADMIN_PRODUCT_SCHEMA.md` দেখুন।

**সতর্কতা:** Delete স্থায়ী। Product delete করলে সংশ্লিষ্ট nested reviews/questions স্বয়ংক্রিয়ভাবে cascade-delete হয় না; প্রয়োজনে সেগুলো আলাদাভাবে পর্যালোচনা করতে হবে।

## 5. Orders ও payment verification

Orders & Payments-এ customer, delivery address, payment method, Transaction ID, total এবং order status দেখা যায়।

bKash/Nagad/Rocket order-এ Transaction ID জমা হলেই payment verified হয় না। Merchant account-এ transaction এবং amount মিলিয়ে নিশ্চিত হওয়ার পরেই Verify চাপুন। ভুল/অমিল হলে Reject ব্যবহার করুন।

Order status: Pending → Processing → Shipped → Delivered; প্রয়োজন অনুযায়ী Cancelled-ও নির্বাচন করা যায়। Status update customer-এর order copy-তেও লেখা হয় এবং status history-তে যোগ হয়।

Cash on Delivery অর্ডার unpaid হিসেবে থাকে; wallet payment verification button শুধু pending verification থাকা wallet payment-এর জন্য সক্রিয়।

## 6. Repair bookings

Repair bookings-এ customer-এর device, issue description, photo link ও status দেখা যায়। Status পরিবর্তন করলে customer-এর booking record-এ status এবং history update হয়।

## 7. Customers ও feedback

Customers-এ Firebase-backed user profile-এর তালিকা দেখা যায়। Reviews & Questions-এ customer feedback দেখা এবং অনুপযুক্ত feedback delete করা যায়। Feedback delete স্থায়ী।

## 8. Settings

বর্তমান Settings পেজে Firebase project/database পরিচিতি, admin claim state, language এবং appearance preference আছে। Language ও theme browser-local preference; এটি customer app-এর settings পরিবর্তন করে না।

## 9. Security ও Firebase rules

- Firestore product write এবং admin collection-group read-এর জন্য trusted `admin == true` claim লাগে।
- Customer profile/order/repair access owner UID দিয়ে সীমাবদ্ধ।
- Product image public read, কিন্তু upload/delete admin claim-নির্ভর।
- Repair photos owner ও admin ছাড়া পড়া যায় না।
- Rules পরিবর্তনের আগে `firestore.rules`, `storage.rules` এবং emulator tests পর্যালোচনা করুন।

Firebase Console-এ rules publish না করা পর্যন্ত repository-তে থাকা rules live project-এ কার্যকর হয় না। Rules publish করার আগে emulator tests চালান।

## 10. Deploy ও known setup requirements

- Admin Panel-এর hosting output হলো `admin-panel/`; `firebase.json`-এ Firebase Hosting সেট করা আছে।
- Vercel deployment-এর root directory `admin-panel`।
- Firebase Cloud Functions source হলো `functions/`; registration OTP-এর জন্য `sendRegistrationOtp` ও `completeRegistration` callable functions ব্যবহৃত হয়।
- OTP mail delivery-এর জন্য EmailJS service ID, template ID, public user ID এবং private key/secret প্রয়োজন। `OTP_HASH_SECRET` ও EmailJS private key secret হিসেবে configure করতে হবে; কোনো secret source code বা GitHub-এ রাখবেন না।
- বর্তমান Cloud Functions deployment flow Firebase Blaze billing চাইতে পারে। Billing upgrade না করে Functions deploy করা যাবে—এমন নিশ্চয়তা নেই। Blaze enable না করে OTP backend চালু করার বিকল্প আগে আলাদাভাবে যাচাই করতে হবে।
- Rocket checkout বর্তমানে merchant number ফাঁকা থাকলে disabled থাকে। Merchant number নিশ্চিত না হওয়া পর্যন্ত Rocket payment চালু করবেন না।

## 11. নিরাপদ পরিচালনা

- Customer App প্রকাশ/Publish করার জন্য এই Admin Panel guide-এর কোনো ধাপ প্রয়োজন নেই।
- Production customer data দিয়ে test order, test repair বা test review তৈরি করবেন না।
- Product/customer/order/feedback delete করার আগে সঠিক record যাচাই করুন।
- Firebase service-account key, EmailJS private key, OTP hash secret বা অন্য credential কখনো commit/share করবেন না।

## Related files

- `ADMIN_PRODUCT_SCHEMA.md` — Android ও Admin Panel-এর shared product schema
- `firestore.rules` — Firestore access rules
- `storage.rules` — Firebase Storage access rules
- `functions/scripts/set-admin-claim.mjs` — trusted admin claim setup
- `firebase.json` — Firebase Hosting, Functions ও rules configuration
