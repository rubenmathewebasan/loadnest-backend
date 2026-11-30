# Payment integration (Maya Checkout sandbox)

1. `POST /checkout` creates the order (pending_payment), reserves codes, then `paymentService.createSession` (Facade) asks `MayaProvider` for a hosted checkout. The order stores `gatewayRef` and `checkoutUrl`. The secret key stays in backend env.
2. The buyer pays on Maya's page. The redirect back is informational only.
3. Maya calls `POST /api/v1/webhooks/maya`. The route reads the **raw body**; `MayaProvider.verifyWebhook` checks the RSA-SHA256 signature (`X-Maya-Webhook-Signature`) and a 5 minute timestamp window. Invalid: 401, nothing stored.
4. The event is stored once (unique `provider + eventId`). A replay returns `duplicate` and changes nothing.
5. The webhook only triggers `settleOrder`: the backend **retrieves the payment from Maya** and compares status, amount and currency. Mismatch: the order is flagged (`AMOUNT_MISMATCH ...`) and not paid. Match: `markPaid` in one transaction: reservation consumed, codes `sold`, order `paid` then `completed`.
6. Failed, cancelled or expired payment: `release` returns stock, codes and coupon usage; the buyer can check out again.
7. **Missed webhook:** `POST /orders/:id/verify-payment` (customer), `POST /admin/orders/:id/reconcile` (admin), and the expiry job (every 60 s, checks Maya before expiring).

**Replay test:** capture a valid webhook, send it twice. Second response is `{status:"duplicate"}`; `PaymentEvent` has one row; order history has one `paid` entry.
Register the webhook for PAYMENT_SUCCESS, PAYMENT_FAILED, PAYMENT_EXPIRED, PAYMENT_CANCELLED at `https://<render-app>/api/v1/webhooks/maya`. Add logs and a screen recording here as evidence.
