const router = require('express').Router();
const express = require('express');
const h = require('../utils/asyncHandler');
const webhook = require('../controllers/webhookController');
// Raw body parser: the signature is computed over the exact bytes received.
router.post('/:provider', express.raw({ type: '*/*', limit: '1mb' }), h(webhook.receive));
module.exports = router;
