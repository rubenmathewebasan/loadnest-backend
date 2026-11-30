# Design patterns and OOP

| Pattern | Problem it solves | Files | Flow | Trade-off | Rejected alternative |
|---|---|---|---|---|---|
| MVC | Keep HTTP, rules and data apart | `routes/`, `controllers/`, `services/`, Prisma models | route -> controller -> service -> Prisma | more files | rules inside route handlers (untestable) |
| Singleton | One DB connection and one validated config | `config/db.js`, `config/env.js`, `patterns/events/orderEvents.js` | module cache returns one instance | shared state, mitigated by freezing env | new PrismaClient per request (exhausts connections) |
| Factory Method | Pick Maya or PayMongo without coupling callers | `patterns/payment/paymentProviderFactory.js`, `PaymentProvider.js`, `MayaProvider.js`, `PayMongoProvider.js`; `discountFactory.js` | `paymentService` asks factory by `order.gatewayProvider` | one more indirection | `if (provider === 'maya')` in services |
| Facade | Hide gateway calls, signature checks, error mapping | `services/paymentService.js` | controllers call `createSession` / `settleOrder` / `handleWebhook` | facade can grow | controllers talking to providers |
| Strategy | Interchangeable coupon math | `patterns/discount/*`, `pricingService.js` | coupon type picks strategy at runtime | small classes for tiny math | switch statement |
| Proxy | Cache, fallback and logging around AI | `patterns/ai/TopupAssistantProxy.js` wraps `TopupAssistantService` (same `recommend`) | `aiController` -> proxy -> real service | stale cache for 5 min | calling Gemini directly |
| Observer | Notifications without touching order logic | `patterns/events/orderEvents.js`, `listeners.js`, emitted by `orderService` | `emit('order.status_changed')` -> listener writes Notification | async errors need logging | notification code inside `markPaid` |

**Abstract class:** `PaymentProvider` (abstract `createCheckout`, `retrievePayment`, `verifyWebhook`, `parseWebhook`; constructing it throws). Subclasses `MayaProvider`, `PayMongoProvider` are used polymorphically via the factory; both paths are exercised by `tests/unit/mayaProvider.test.js` and the pricing/abstract test. `DiscountStrategy` has `PercentageDiscount` and `FixedDiscount`.
**Composition:** `checkoutService` has pricing, coupon, voucher, purchase-limit, order and payment services as collaborators (has-a), which keeps each testable and avoids a deep hierarchy. Inheritance is used only for the provider and discount families where subclasses are true variants.
**Encapsulation:** voucher state changes only inside `voucherService`; order status only through `orderStateMachine` + `orderService.changeStatus`.
**Refactor note (fill in with your before/after and commit hash):** replaced stock-number reservation with code-level reservation, moving all voucher state changes into `voucherService`.
