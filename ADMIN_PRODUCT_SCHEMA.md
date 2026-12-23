# Admin product document schema

The Android customer app reads product documents from `products/{productId}`. The separate admin application should include these fields in its Add/Edit Product form and write them to the same Firestore document.

| Field | Firestore type | Required | Purpose |
|---|---|---:|---|
| `id` | number | yes | Numeric product ID used by Android |
| `name` | string | yes | Product title |
| `brand` | string | no | Brand |
| `modelSku` | string | no | Model number or SKU |
| `warranty` | string | no | Warranty duration/terms |
| `specifications` | map<string,string> | no | Arbitrary specification key/value pairs |
| `description` | string | no | Full description |
| `price` | number | yes | Current price |
| `originalPrice` | number | no | List price |
| `category` | string | yes | Category |
| `badge` | string | no | Optional badge |
| `colors` | array<string> | no | Available colors |
| `type` | string | no | Existing Android-compatible product type code (bud, chg, cas, pb, cab, wat, std, spk); keep this compact value stable for existing customer UI behavior. |
| `productSubcategory` | string | no | Descriptive category-specific product type/sub-category shown in the Admin Panel; ignored safely by older Android clients. |
| `imageUrl` | string | no | First product image; retained for compatibility with older Android cards |
| `images` | array<string> | no | Up to 4 HTTPS image URLs or compressed JPEG Base64 Data URLs; first item must match `imageUrl`. Each Base64 Data URL should be no larger than 170 KiB so the product document stays below Firestore's 1 MiB document limit. |
| `stockQuantity` / `stock` | number | no | Admin stock count; retained for existing Admin Panel stock workflows. |
| `compatibleBatteryModels` | array<string> | no | Verified phone models compatible with this battery. |
| `compatibleDisplayModels` | array<string> | no | Verified phone models compatible with this display/LCD. |
| `compatiblePartModels` | array<string> | no | Verified phone models compatible with this repair part. |
| `compatibleCoverModels` | array<string> | no | Phone models supported by this cover/case. |
| `compatibleGlassModels` | array<string> | no | Phone models supported by this tempered glass/screen protector. |

Example specifications:
```json
{
  "Display": "6.7-inch AMOLED",
  "Connectivity": "Bluetooth 5.3",
  "Compatibility": "Android and iOS"
}
```

Product writes remain restricted by `firestore.rules` to authenticated users with the trusted Firebase custom claim `admin == true`.

Customer feedback paths:
- `products/{productId}/reviews/{autoId}`
- `products/{productId}/questions/{autoId}`

Each feedback document contains `productId`, `userId`, `userName`, `userEmail`, `message` and server-generated `createdAt`. The Android app displays feedback in real time. Customers may create feedback only for their own authenticated UID; only admins may edit or delete it.
