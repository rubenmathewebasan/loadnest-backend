# LoadNest Backend (Express + Prisma + Supabase)

Prepaid digital voucher store API (demo products only). Layers: `routes -> controllers -> services -> Prisma`. Money is integer centavos.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in (Supabase: `DATABASE_URL` = pooled, `DIRECT_URL` = direct).
   Generate the code-encryption key once: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and put it in `CODE_ENCRYPTION_KEY`. Back it up: without it stored codes cannot be read.
3. `npx prisma migrate dev --name loadnest` (creates the new tables), then `npm run seed`
4. `npm run dev` -> http://localhost:4000/api/v1/health
5. `npm run test:unit` (no database). `npm run test:integration` needs a separate test database: copy `.env` to `.env.test`, point `DATABASE_URL`/`DIRECT_URL` at it, run `npx prisma migrate deploy` once with that file's values, then run the tests.
6. Swagger UI: http://localhost:4000/api-docs (contract in `openapi.yaml`).
7. Defense demos: `npm run demo:race`, `npm run demo:limit`, then `npm run demo:cleanup`.

Database note: the old BookNook `init` migration is still in `prisma/migrations`. `npx prisma migrate dev --name loadnest` adds the LoadNest changes on top. If Prisma complains about existing rows or drift on a development database, run `npm run db:reset` (this erases dev data).

Versioning: the API lives under `/api/v1`. A breaking change would ship as `/api/v2` next to v1, with v1 kept during a deprecation period; additive changes stay in v1.

Demo logins (test only, password `Password123!`): admin@booknook.test, customer@booknook.test, buyer2@booknook.test.
Reset dev DB: `npm run db:reset`. All voucher codes in the seed are fictional.

## Payments (Maya sandbox)
- Put your sandbox keys in `.env`. Register your public webhook URL for PAYMENT_SUCCESS, PAYMENT_FAILED, PAYMENT_EXPIRED and PAYMENT_CANCELLED:
  `https://<your-render-app>/api/v1/webhooks/maya` (use a tunnel locally; Maya cannot reach localhost).
- Every webhook must carry a valid `X-Maya-Webhook-Signature` (RSA-SHA256, checked against Maya's public keys) and a fresh timestamp.
- Webhooks only trigger a re-check: the backend retrieves the payment from Maya and compares status, amount and currency before marking an order paid. Voucher codes are revealed only after that.
- Missed webhook recovery: `POST /orders/:id/verify-payment` (customer) or `POST /admin/orders/:id/reconcile` (admin), plus the expiry job.
- `PAYMENT_PROVIDER=paymongo` switches to the PayMongo adapter.

## API
Base `/api/v1`. Checkout requires an `Idempotency-Key` header. Voucher codes: `GET /orders/:id/codes` (owner of a paid order only). Admin: `POST /admin/products/:id/codes` uploads codes. AI: `POST /ai/topup-finder`.

## Patterns (for docs/design-patterns-oop.md)
MVC (folders) | Singleton (`config/db.js`, `config/env.js`, `orderEvents`) | Factory (`paymentProviderFactory`, `discountFactory`) |
Facade (`paymentService`) | Strategy (`patterns/discount/*`) | Observer (`orderEvents` + `listeners`) | Proxy (`TopupAssistantProxy`).
Abstract classes: `PaymentProvider` (Maya, PayMongo) and `DiscountStrategy` (Percentage, Fixed). Composition: `checkoutService` uses pricing, coupon, voucher, purchase-limit, order and payment services.
