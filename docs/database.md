# Database (PostgreSQL on Supabase, Prisma ORM)

Money is stored as integer centavos. Seed: `npm run seed` (repeatable, 20 products, 5 categories, 3 users, 3 coupons). Reset (development only): `npm run db:reset`.

```mermaid
erDiagram
  User ||--o{ Order : places
  User ||--o{ CartItem : has
  Category ||--o{ Product : groups
  Product ||--o{ VoucherCode : "has codes"
  Product ||--o{ OrderItem : sold_as
  Product ||--o{ Reservation : reserved
  Product ||--o{ StockAdjustment : audited
  Order ||--o{ OrderItem : contains
  Order ||--o{ Reservation : holds
  Order ||--o{ VoucherCode : "delivers"
  Order ||--o{ OrderStatusHistory : logs
  Order ||--o{ PaymentEvent : receives
  Order ||--o| CouponRedemption : uses
  Coupon ||--o{ CouponRedemption : redeemed
```

Key constraints: `User.email` unique; `Order(userId, idempotencyKey)` unique (duplicate checkout); `Order.gatewayRef` unique; `PaymentEvent(provider, eventId)` unique (webhook replay); `VoucherCode(productId, codeHash)` unique (no duplicate codes); indexes on `VoucherCode(productId,status)`, `Order.status`, `Product.priceCents`. Products are soft-deleted so order history never orphans.
Transactions: checkout (user row lock, daily limit, stock guard, order, `FOR UPDATE SKIP LOCKED` code reservation), release, markPaid, code upload/retire. Codes are AES-256-GCM encrypted (`CODE_ENCRYPTION_KEY`).
