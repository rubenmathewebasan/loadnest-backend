const router = require('express').Router();
const h = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');
const { authenticate, requireRole } = require('../middleware/auth');
const { authLimiter, aiLimiter } = require('../middleware/rateLimit');
const auth = require('../controllers/authController');
const catalog = require('../controllers/catalogController');
const cart = require('../controllers/cartController');
const orders = require('../controllers/orderController');
const ai = require('../controllers/aiController');
const admin = require('../controllers/adminController');

// ---- public ----
router.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));
router.post('/auth/register', authLimiter, validate(s.register), h(auth.register));
router.post('/auth/login', authLimiter, validate(s.login), h(auth.login));
router.get('/products', validate(s.productQuery), h(catalog.listProducts));
router.get('/products/:id', validate(s.idParam), h(catalog.getProduct));
router.get('/categories', h(catalog.categories));

// ---- authenticated customer ----
router.use(authenticate);
router.get('/auth/me', h(auth.me));
router.get('/cart', h(cart.get));
router.post('/cart/items', validate(s.cartAdd), h(cart.add));
router.patch('/cart/items/:productId', validate(s.cartSet), h(cart.set));
router.delete('/cart/items/:productId', validate(s.productIdParam), h(cart.remove));
router.post('/checkout', validate(s.checkout), h(orders.checkout));
router.get('/orders', validate(s.pageQuery), h(orders.list));
router.get('/orders/:id', validate(s.idParam), h(orders.get));
router.get('/orders/:id/codes', validate(s.idParam), h(orders.codes));
router.post('/orders/:id/cancel', validate(s.idParam), h(orders.cancel));
router.post('/orders/:id/verify-payment', validate(s.idParam), h(orders.verifyPayment));
router.get('/notifications', h(orders.notifications));
router.post('/ai/topup-finder', aiLimiter, validate(s.aiQuery), h(ai.topupFinder));
// Deprecated alias kept only so old Postman requests keep working; delete once they use /ai/topup-finder.
router.post('/ai/course-assistant', aiLimiter, validate(s.aiQuery), h(ai.topupFinder));

// ---- admin (every route below requires the admin role) ----
const adminRouter = require('express').Router();
adminRouter.use(requireRole('admin'));
adminRouter.get('/dashboard', h(admin.dashboard));
adminRouter.get('/products', validate(s.productQuery), h(admin.listProducts));
adminRouter.post('/products', validate(s.adminProductCreate), h(admin.createProduct));
adminRouter.patch('/products/:id', validate(s.adminProductUpdate), h(admin.updateProduct));
adminRouter.delete('/products/:id', validate(s.idParam), h(admin.deleteProduct));
adminRouter.post('/products/:id/codes', validate(s.codeUpload), h(admin.uploadCodes));
adminRouter.post('/products/:id/stock-adjustments', validate(s.stockAdjust), h(admin.adjustStock));
adminRouter.get('/orders', validate(s.adminOrderQuery), h(admin.listOrders));
adminRouter.get('/orders/:id', validate(s.idParam), h(admin.getOrder));
adminRouter.post('/orders/:id/status', validate(s.adminOrderStatus), h(admin.setOrderStatus));
adminRouter.post('/orders/:id/reconcile', validate(s.idParam), h(admin.reconcile));
adminRouter.get('/coupons', h(admin.listCoupons));
adminRouter.post('/coupons', validate(s.couponCreate), h(admin.createCoupon));
adminRouter.patch('/coupons/:id', validate(s.couponUpdate), h(admin.updateCoupon));
router.use('/admin', adminRouter);

module.exports = router;
