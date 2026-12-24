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
| `images` | array<string> | no | Up to 4 HTTPS hosted image URLs; first item must match `imageUrl`. The free URL importer requires a verified Cloudinary HTTPS URL before publishing and never hotlinks the source product image. |
| `stockQuantity` / `stock` | number | no | Admin stock count; retained for existing Admin Panel stock workflows. |
| `productStatus` | string | no | Admin catalogue status: `published`, `draft`, or `archived`. Missing values are treated as `published` for backward compatibility. `Inactive` is derived from `inStock: false` with positive stock; `Out of Stock` is derived from zero stock. |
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


## URL Product Importer MVP (separate draft collections)

The importer never writes directly to the customer catalogue until an Admin explicitly approves publication.

### Import job document: \`productImportJobs/{jobId}\`

- \`sourceUrl\`: HTTPS URL on the configured allowlist
- \`createdBy\`: admin UID
- \`jobStatus\`: \`queued | fetching | needs_review | imported | failed\`
- \`productStatus\`: \`draft | published\`
- \`draftId\`, \`error\`, \`manualEntryRequired\`, \`createdAt\`, \`updatedAt\`

### Draft document: \`productImportDrafts/{jobId}\`

\`sourceCurrency\`, \`costPrice\`, \`mrp\`, \`stock\`, \`barcode\`, \`compatibleModels\`, and \`fieldSources\` are stored separately from the customer-facing legacy fields. Unknown scalar values are \`null\`; they are never converted to zero or invented. Unknown list values are \`null\`; known but empty image lists remain \`[]\`.

The draft schema also includes \`sourceUrl\`, \`jobStatus\`, \`productStatus\`, \`sku\`, \`brand\`, \`category\` (Charger/Cable/Cover/Glass/Audio/PowerBank/Other), \`title_en\`, \`title_bn\`, \`sourcePrice\`, \`sellingPrice\`, \`currency\`, \`warranty\`, \`shortDesc_en\`, \`shortDesc_bn\`, \`specs\`, \`variants\`, \`images\`, \`warnings\`, \`imageStatus\`, and \`sourceAvailability\`.

The free MVP uses a Cloudflare Worker + Cloudflare Queues + Cloudflare D1 for URL fetching, job state, drafts and private commercial/source metadata. Cost price and source evidence remain in D1 and are never copied into the public customer product document. Firebase Cloud Functions, Google Cloud Tasks, Cloud Run and Firebase Storage are not required by this route. The Worker verifies Firebase ID tokens and the admin custom claim. Publish requires a positive Admin-entered costPrice, valid positive sellingPrice, a verified non-placeholder Cloudinary HTTPS image URL, a reviewed draft, and no duplicate source URL/SKU/barcode found in the importer or existing Firestore catalogue. Existing products are never overwritten. The source image is shown only as a reference; an Admin must upload/verify a Cloudinary image URL manually. CAPTCHA/403/rate-limit challenges are not bypassed; use manual entry. Existing Firestore Security Rules remain unchanged.
