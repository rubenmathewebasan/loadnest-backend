# LoadNest Business Rules

LoadNest sells prepaid digital vouchers (all demo data). Each rule is enforced on the server; the client cannot change it.

| # | Rule | Enforced by | Error |
|---|------|-------------|-------|
| R1 | **One-time codes.** Every voucher code is sold exactly once. At checkout the server reserves specific codes in a row-locked step (`FOR UPDATE SKIP LOCKED`), so two buyers can never receive the same code. If there are not enough codes the whole checkout is rolled back. | `POST /checkout`, `voucherService.reserveCodes` | 409 OUT_OF_STOCK |
| R2 | **Codes appear only after verified payment.** Codes become `sold` and visible only after the gateway confirms status, amount and currency. Until then `GET /orders/:id/codes` is refused. Unpaid, cancelled or expired orders release their codes back to `available`. | `paymentService.settleOrder`, `orderService.markPaid`, `GET /orders/:id/codes` | 409 ORDER_NOT_PAID |
| R3 | **Codes are private.** Only the owner of a paid order can read its codes. Another customer gets 404. Codes are stored encrypted (AES-256-GCM) and never appear in order lists, admin order views, logs or the AI prompt. | `orderService.getCodesForUser`, `utils/codeVault` | 404 ORDER_NOT_FOUND |
| R4 | **Daily purchase limit.** One account may buy at most `Category.dailyLimit` vouchers per category per day (Manila time, midnight to midnight). Pending-payment and paid orders count; cancelled and expired orders do not. The buyer's row is locked during checkout so simultaneous checkouts cannot bypass the limit. | `POST /checkout`, `purchaseLimitService` | 422 DAILY_LIMIT_REACHED (details: limit, alreadyBought, requested, resetsAt) |
| R5 | Prices and totals are computed on the server only. Delivery is digital, so the delivery fee is always 0. | `checkoutService`, `pricingService` | n/a |
| R6 | Stock is a counter equal to the number of available codes. It is reserved atomically at checkout and returned on cancel, failed or expired payment. It changes only by code upload, checkout, release or retirement. | `checkoutService`, `orderService.release`, `voucherService` | 409 OUT_OF_STOCK |
| R7 | Admin stock changes are audited (previous value, new value, reason, actor, time). Stock cannot go below zero. Adding stock = uploading codes; negative adjustments retire unsold codes only. | `POST /admin/products/:id/codes`, `POST /admin/products/:id/stock-adjustments` | 409 STOCK_WOULD_BE_NEGATIVE, 422 VALIDATION_ERROR |
| R8 | Coupons: minimum spend, expiry, usage limit, per-customer limit. | `couponService` | 422 COUPON_* |
| R9 | Repeating a checkout with the same Idempotency-Key returns the same order. | unique (userId, idempotencyKey) | 400 IDEMPOTENCY_KEY_REQUIRED |
| R10 | Orders follow a state machine: pending_payment -> paid -> completed; pending_payment -> cancelled or expired. A paid order cannot be cancelled. | `orderStateMachine` | 409 ILLEGAL_TRANSITION |
| R11 | Orders become paid only after the gateway confirms status, amount and currency. A mismatch flags the order and does not mark it paid. | `paymentService.settleOrder` | flagged order |
| R12 | Webhooks must carry a valid Maya signature (RSA-SHA256, 5 minute timestamp window). Events are stored once, so replays change nothing. | `MayaProvider.verifyWebhook`, `paymentService.handleWebhook` | 401 INVALID_SIGNATURE |
| R13 | Admin routes need the admin role. | `requireRole('admin')` | 403 FORBIDDEN |
| R14 | The AI assistant may only return products that exist in the database and have codes in stock. Names, prices and stock come from the database. | `topupAssistantService`, `TopupAssistantProxy` | 503/fallback to keyword search |
| R15 | Delivery is digital: no address, delivery fee always 0, order shows `deliveryMethod: digital`. | `checkoutService`, `Order.deliveryMethod` | n/a |

## Level 3 features
1. **One-time voucher codes** (R1, R2, R3, R6): new `VoucherCode` table, row-locked reservation, delivery only after verified payment.
2. **Daily purchase limit** (R4): new `Category.dailyLimit`, per-category counting over pending and paid orders, resets at midnight Manila time.
