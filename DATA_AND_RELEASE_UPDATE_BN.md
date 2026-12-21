# ডাটা ও রিলিজ আপডেট

## যুক্ত করা হয়েছে
- Products এখন `products` Firestore collection থেকে লোড হয়; Firestore-এ পণ্য না থাকলে তালিকা ফাঁকা থাকবে। ডেমো ৮ পণ্যে fallback নেই।
- Cart `users/{uid}/cartItems/{itemId}` subcollection-এ item-wise সেভ/লোড/মুছে ফেলে।
- Wishlist `users/{uid}.wishlistIds`-এ merge করে সংরক্ষণ হয়।
- Address `users/{uid}.addresses`-এ সংরক্ষণ হয়।
- Repair booking `users/{uid}/repairOrders/{orderId}`-এ সেভ হয়; live snapshot listener দিয়ে স্ট্যাটাস আপডেট আসে।
- Checkout order `orders/{orderId}`-এ সেভ হয় এবং `users/{uid}/orders/{orderId}`-এ কপি হয়। Account order history-তে আসল Firestore order এবং status দেখায়; order/repair notifications-ও live data থেকে আসে।
- Language ও dark mode Preferences DataStore-এ সেভ হয়।
- Room, Retrofit, Moshi, firebase-ai এবং সংশ্লিষ্ট KSP processors-এর app dependencies বাদ দেওয়া হয়েছে। EmailJS-এর জন্য OkHttp রাখা হয়েছে।
- App name `Mobile Service Center` রাখা হয়েছে। `google-services.json`-এ applicationId `com.aistudio.mobilesupport.app.hswjow`-এর matching Android client রাখা হয়েছে।

## Firestore Products schema
`products/{productId}` document-এ blueprint অনুযায়ী `id`, `name`, `price`, `originalPrice`, `category`, `badge`, `description`, `imageUrl`, `rating`, `type` রাখুন। ঐচ্ছিক `colors`, `reviewsCount` ফিল্ডও সমর্থিত। Products read public এবং write admin claim-নির্ভর—বর্তমান `firestore.rules` অনুযায়ী।

## এখনো অসম্পূর্ণ / বাহ্যিক তথ্য প্রয়োজন
- bKash/Nagad/Rocket-এর merchant gateway credentials/API এবং server-side callback/webhook ছাড়া প্রকৃত পেমেন্ট গ্রহণ/যাচাই করা যায় না। বর্তমানে এগুলো payment selection/instructions; টাকা আদায়ের integration নয়।
- Product Detail থেকে লগইন করা customer review ও question জমা দিতে পারে; ডেটা `products/{productId}/reviews` এবং `products/{productId}/questions`-এ সংরক্ষিত হয়। Customer নিজে feedback তৈরি করতে পারে, Admin moderation করতে পারে।
- Home screen-এর Customer Reviews এখন Firestore-এর বাস্তব review থেকে আসে; কোনো review না থাকলে empty state দেখায়, hardcoded sample testimonial দেখায় না।
- Notifications screen বর্তমানে live order ও repair status-এর in-app summary দেখায়; push notification service এখনো যুক্ত নয়।
- Payment Methods-এ shop-এর configured merchant numbers দেখানো হয়; গ্রাহকের payment token/card vault বা gateway-based saved method নেই।
- Release keystore তৈরি/সাইনিং করা হয়নি: নিরাপদ release keystore বানাতে মালিকের নির্ধারিত password ও key custody প্রয়োজন। কোনো password/keystore বানিয়ে দেওয়া হয়নি।
- Gradle build চালানো যায়নি, কারণ wrapper-এর Gradle 9.3.1 distribution এই পরিবেশে নেই এবং `services.gradle.org`-এ নেটওয়ার্ক DNS ব্যর্থ হয়েছে। তাই APK compile/runtime/Firebase live verification হয়নি।
- Firestore-এ products data seed করা আছে কি না এই ZIP থেকে জানা যায় না; live Firebase project-এ যাচাই করা হয়নি।
