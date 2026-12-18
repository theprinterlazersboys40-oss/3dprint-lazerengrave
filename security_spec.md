# Security Specification & Payload-First TDD (`Layer & Beam`)

## 1. Data Invariants
1. **Settings (`settings/printPricing`, `settings/laserPricing`)**: Publicly readable for live quoting, writable exclusively by verified studio admins (`isAdmin()`). Must enforce non-negative pricing bounds (including all 43 Bambu filament per-gram rates between `0..100`, plus `laserPricing.byoItemPrice` and `laserPricing.stainPricePerItem` between `0..1000`) and server timestamp (`request.time`).
2. **Material & Stain Catalog (`printMaterials/{materialId}`, `laserMaterials/{materialId}`, `stainOptions/{stainId}`)**: Publicly readable catalog with zero PII; writable exclusively by verified studio admins (`isAdmin()`). Supports all 43 Bambu Lab filament types (`plaType`) and 21 xTool S1 laser categories. Document IDs must match `^[a-zA-Z0-9_\-]+$`.
3. **Orders (`orders/{orderId}`)**: Contains customer PII (`customerName`, `customerEmail`), with optional `stainId`/`stainLabel` bounded fields for stained wood orders. Strictly readable (`get` and `list`) ONLY by the order's `ownerId == request.auth.uid` or `isAdmin()`.
   - On `create`: User must be signed in with verified email (`email_verified == true`), `ownerId` must equal `request.auth.uid`, initial `status` must be `'Not Viewed'`, `createdAt == request.time`, `updatedAt == request.time`.
   - On `update`:
     - Customer (`isOwner()`): May ONLY cancel their own order before printing starts (`existing().status in ['Not Viewed', 'Viewed']`) (`affectedKeys().hasOnly(['status', 'updatedAt'])`), with `incoming().status == 'Cancelled'`. Once status is `'Printing'` or later, cancellation is rejected. Cannot tamper with `ownerId`, `totalPrice`, `createdAt`, or advance fabrication status.
     - Admin (`isAdmin()`): May update `status`, `notes`, and `updatedAt` (with `ownerId` and `createdAt` immutable).
   - Terminal State Locking: Once `status` is `'Picked Up'` or `'Cancelled'`, non-admin updates are strictly rejected.
4. **Order Messages (`orders/{orderId}/messages/{messageId}`)**: Strictly readable (`get` and `list`) and creatable ONLY by `isAdmin()` or the parent order's verified `ownerId`. `senderId` must equal `request.auth.uid`, non-admins can only send `senderRole == 'client'`, and `body` is bounded to 1..1000 characters. Immutable (`update` and `delete` blocked).
5. **Special Requests (`specialRequests/{requestId}` and `/messages/{messageId}`)**: Strictly private between the verified creator (`ownerId == request.auth.uid`) and studio admins (`isAdmin()`). On create, `status` must be `'Open'` and `quotedPrice` cannot be set by clients. Only admins may set `quotedPrice`; clients may only accept a quoted price (`Negotiating` -> `Price Agreed` when `quotedPrice` exists) or cancel (`Open`/`Negotiating` -> `Cancelled`).
6. **Admins (`admins/{adminId}`)**: Only readable by self or admin; client writes blocked. Bootstrapped studio admin emails (`theprinterlazersboys40@gmail.com`, `jayshawncof@sics.org`, `swalsh@sics.org`, `oscardil@sics.org`, `camrich@sics.org`) require verified user status (`isVerifiedUser()`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Order Create**: `ownerId: "victim-uid"` when signed in as `"attacker-uid"` -> Rejected (`PERMISSION_DENIED`).
2. **Privilege Escalation via Shadow Field**: Order create includes `isAdmin: true` or `discountOverride: 100` -> Rejected by `data.keys().hasOnly(...)`.
3. **Email Spoofing Attack**: Auth token has `email: "theprinterlazersboys40@gmail.com"` with `email_verified: false` -> Rejected by `isAdmin()` requiring `email_verified == true`.
4. **Customer Status Shortcutting**: Customer updates own order from `'Not Viewed'` directly to `'Picked Up'` -> Rejected (`PERMISSION_DENIED`).
5. **Customer Price Tampering**: Customer updates `totalPrice: 0.01` on existing order -> Rejected by `affectedKeys().hasOnly(['status', 'updatedAt'])`.
6. **Terminal State Violation**: Customer tries to update an order whose `status` is already `'Viewed'` or `'Picked Up'` -> Rejected.
7. **PII Blanket Scrape (`list`)**: Authenticated user queries `collection(db, 'orders')` without `where('ownerId', '==', auth.uid)` -> Rejected by `allow list: if isAdmin() || (isSignedIn() && resource.data.ownerId == request.auth.uid)`.
8. **PII Cross-User `get`**: Non-admin user requests `getDoc(doc(db, 'orders', 'other-users-order'))` -> Rejected.
9. **Path Variable Poisoning**: Create/update with document ID containing `/` or >128 chars -> Rejected by `isValidId()`.
10. **Denial-of-Wallet String Bomb**: Order `notes` exceeds 500 chars or `projectTitle` exceeds 120 chars -> Rejected by `.size()` bounds.
11. **Temporal Forgery**: Order create sets `createdAt` to a client-chosen past timestamp instead of `request.time` -> Rejected.
12. **Unauthorized Inventory / Pricing Mutation**: Non-admin authenticated user attempts to write `settings/printPricing` or `printMaterials/pla-1` -> Rejected (`PERMISSION_DENIED`).
