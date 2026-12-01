# Test plan and results

Run: `npm run test:unit` (no database) and `npm run test:integration` (needs `.env.test` pointing to a SEPARATE test database after `npx prisma migrate deploy`).
Fill the **Actual** column from your real run. Do not claim a pass you have not seen.

| # | Test | Expected | Actual (date) |
|---|---|---|---|
| U1 | codeVault round trip, tamper, fingerprint | decrypt equals input; tampered value throws | |
| U2 | dailyLimit rules and Manila day window | violation reported with numbers; reset at midnight UTC+8 | |
| U3 | MayaProvider signature, timestamp, status mapping | valid accepted; altered, old or unsigned rejected | |
| U4 | pricing + abstract classes | integer centavos; abstract classes cannot be instantiated | |
| U5 | order state machine | allowed moves pass; illegal move 409 ILLEGAL_TRANSITION | |
| I1 | auth: duplicate email, invalid password, object-valued credentials (operator-injection attempt) | 409, generic 401, 422 | |
| I2 | roles | customer 403, no token 401 on admin routes | |
| I3 | pricing and delivery | tampered total 422; server-calculated total; shipping 0; codes 409 ORDER_NOT_PAID; other user 404; replayed idempotency key returns the same order | |
| I4 | last code race | one 201, one 409 OUT_OF_STOCK, 1 reserved, stock 0 | |
| I5 | daily limit | 422 DAILY_LIMIT_REACHED with resetsAt | |
| I6 | webhook bad signature | 401, no PaymentEvent row | |
| I7 | AI fallback | 200 source fallback, no sold-out or code text | |
| M1 | Maya sandbox payment end to end, webhook replay, missed webhook reconcile | order paid once; replay duplicate; reconcile recovers | |
