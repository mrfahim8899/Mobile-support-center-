# Admin Point of Sale (POS) Schema

The browser-based Admin Panel stores in-person sales in the root Firestore collection:

- `posSales/{autoId}`

Only authenticated users with the trusted Firebase custom claim `admin == true` may read, create, update, or delete POS sale documents. Customer clients cannot access this collection.

## Sale document

| Field | Type | Meaning |
|---|---|---|
| `saleId` | string | Firestore document ID |
| `source` | string | `admin_pos` |
| `items` | array<map> | Product ID, name, category, quantity, unit price and line total |
| `subtotal` / `total` | number | Sale total in BDT |
| `customerName` | string | Optional walk-in customer name |
| `customerPhone` | string | Optional walk-in customer phone |
| `paymentMethod` | string | Cash, bKash, Nagad, or Rocket |
| `paymentStatus` | string | `Paid` when the admin records the completed in-person sale |
| `transactionId` | string | Required for wallet payments; blank for cash |
| `status` | string | `Completed` |
| `createdBy` | string | Admin Firebase UID |
| `createdAt` | timestamp | Firestore server timestamp |

## Stock integrity

POS checkout uses a Firestore transaction. It reads all selected product documents, validates the available stock, decreases `stockQuantity` and `stock`, updates `inStock`, and creates the POS sale record atomically. If any product is missing, inactive, or has insufficient stock, the entire transaction fails and no sale is recorded.

The Admin Panel's Finances and Analytics modules include POS sales from this collection. Online orders remain in the existing `orders` collection and are not rewritten by POS.
