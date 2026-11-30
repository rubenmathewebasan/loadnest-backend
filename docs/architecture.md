# Architecture

```mermaid
flowchart LR
  B[Browser / React PWA] -- HTTPS JSON + JWT --> API[Express API - trusted]
  API --> DB[(PostgreSQL)]
  API -- create session / retrieve payment --> M[Maya Checkout sandbox]
  M -- signed webhook --> API
  API -- candidates only --> G[Gemini]
```

Layers: `routes -> controllers -> services -> Prisma`. The browser is untrusted: it never sets prices, never sees the Maya secret, the AI key or the encryption key.

## Checkout sequence
```mermaid
sequenceDiagram
  participant C as Customer
  participant A as API
  participant D as DB
  participant M as Maya
  C->>A: POST /checkout (Idempotency-Key)
  A->>D: lock user, daily limit, stock guard, create order, reserve codes
  A->>M: create checkout session
  A-->>C: 201 order + checkoutUrl
  C->>M: pay on hosted page
  M->>A: webhook (signature checked on raw body)
  A->>M: retrieve payment (status, amount, currency)
  A->>D: markPaid: codes sold, order paid, completed
  C->>A: GET /orders/:id/codes -> codes
  Note over A,M: Missed webhook: verify-payment, admin reconcile or expiry job calls the same retrieve step
```
