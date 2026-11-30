# What changed from BookNook to LoadNest

## New files
- `src/services/voucherService.js`: reserve, release, sell, upload and retire codes (row-locked SQL).
- `src/services/purchaseLimitService.js` and `src/utils/dailyLimit.js`: the daily purchase limit.
- `src/utils/codeVault.js`: AES-256-GCM encryption of codes and duplicate fingerprints.
- `tests/unit/dailyLimit.test.js`, `codeVault.test.js`, `mayaProvider.test.js`.

## Renamed
- `courseAssistantService.js` -> `topupAssistantService.js`; `CourseAssistantProxy.js` -> `TopupAssistantProxy.js`.

## Deleted (bookstore-only)
- `studentController.js`, `studentService.js`; pickup slots, courses, student discount, `isbn`/`edition`/`author`.

## Edited
- `prisma/schema.prisma`: `VoucherCode`, `VoucherStatus`, `Category.dailyLimit`, `Product.brand`; removed `PickupSlot`, `Course`, `CourseBook`, `StudentVerification`, `User.isStudentVerified`, `Order.studentDiscountCents`, `Order.pickupSlotId`; order statuses are now pending_payment, paid, completed, cancelled, expired.
- `checkoutService`, `orderService`, `orderStateMachine`, `pricingService`, `productService`, `adminService`, `authService`, `aiRetrievalService`, controllers, routes, validators, listeners, seed, env.

## API changes (update Postman)
- Checkout body: remove `pickupSlotId` (unknown fields are rejected with 422).
- `GET /pickup-slots`, `/courses`, `/student-verifications*`, `/admin/pickup-slots`, `/admin/courses*`: removed.
- New: `GET /orders/:id/codes`, `POST /admin/products/:id/codes`, `POST /ai/topup-finder` (`/ai/course-assistant` still works as a deprecated alias).
- `POST /admin/products/:id/stock-adjustments` now accepts only a negative `delta` (retires unsold codes).
- `POST /admin/products` no longer accepts `stock`, `author`, `isbn`, `edition`; use `brand`.
- Order status `processing` and `ready_for_pickup` no longer exist.

## Added in the final pass
- `tests/integration/api.test.js` (7 Supertest tests: auth, roles, pricing, last-code race, daily limit, webhook signature, AI fallback), `tests/setup.js`, `jest.config.js`.
- `openapi.yaml` + Swagger UI at `/api-docs` (new dependencies `swagger-ui-express`, `yaml`: run `npm install` to refresh `package-lock.json`).
- `scripts/demo.js` (race, limit, cleanup) for the defense.
- `Order.deliveryMethod` (default `digital`), docs: `ai-integration`, `payment-integration`, `database`, `architecture`, `design-patterns-oop`, `test-plan`.
- Removed the leftover `MayaProvider_old_text.js` and a duplicate env key; fixed the Manila test expectation.
