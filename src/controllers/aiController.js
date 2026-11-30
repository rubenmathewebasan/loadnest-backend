const { TopupAssistantService } = require('../services/topupAssistantService');
const TopupAssistantProxy = require('../patterns/ai/TopupAssistantProxy');
const { ok } = require('../utils/response');
const assistant = new TopupAssistantProxy(new TopupAssistantService());
exports.topupFinder = async (req, res) => ok(res, await assistant.recommend(req.valid.body.query, { requestId: req.id }));
