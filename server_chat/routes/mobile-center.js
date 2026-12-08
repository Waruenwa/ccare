const express = require('express');
const { auth, normalizeIdCard, isValidIdCard } = require('../middleware/auth');
const { getCenter, enabled } = require('../services/chatCenter');
const router = express.Router();
router.use((req, res, next) => enabled() ? next() : next('router'));
const paths = ['/getmessages', '/postmessages', '/getUser', '/getPageMessages', '/getstatusend', '/getStatusSendAdmin', '/chat/session', '/chat/start'];
router.use(paths, auth, (req, res, next) => {
  req.centerCustomerId = normalizeIdCard(req.user?.id_card);
  if (!isValidIdCard(req.centerCustomerId)) return res.status(401).json({ error: 'Unauthorized' });
  const requested = req.query.id_card || req.body?.id_card;
  if (requested && normalizeIdCard(requested) !== req.centerCustomerId) return res.status(403).json({ error: 'Forbidden' });
  next();
});
const run = (handler) => async (req, res) => {
  try { await handler(req, res, getCenter()); }
  catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Chat request failed' }); }
};
router.get('/chat/session', run(async (req, res) => {
  res.json(await require('../services/armaBot').getArmaBot().session(req.centerCustomerId));
}));
router.post('/chat/start', run(async (req, res) => {
  res.json(await require('../services/armaBot').getArmaBot().start(req.centerCustomerId, req.body.sender));
}));
router.get('/getPageMessages', run(async (req, res, center) => res.json(await center.mobileHistory(req.centerCustomerId, req.query.page, req.query.limit, req.query.anchor))));
router.get('/getmessages', run(async (req, res, center) => res.json((await center.mobileHistory(req.centerCustomerId, 1, 100)).messages)));
router.get('/getUser', run(async (req, res, center) => {
  const conv = await center.conversations.findOne({ channel: 'ARMA', externalUserId: req.centerCustomerId }, { sort: { lastMessageAt: -1 } });
  res.json([{ _id: req.centerCustomerId, sender: conv?.displayName || '', status_connect: 'U' }]);
}));
router.get('/getstatusend', run(async (req, res, center) => {
  const conv = await center.conversations.findOne({ channel: 'ARMA', externalUserId: req.centerCustomerId }, { sort: { lastMessageAt: -1 } });
  res.json({ status: 200, results: [{ status_end: conv?.status === 'CLOSED' ? 'END' : conv?.assignedAgentId ? 'N' : 'Y' }] });
}));
router.get('/getStatusSendAdmin', run(async (req, res, center) => {
  const conv = await center.conversations.findOne({ channel: 'ARMA', externalUserId: req.centerCustomerId }, { sort: { lastMessageAt: -1 } });
  res.json({ status: 200, totalSA: conv ? await center.unread(String(conv._id), `customer:${req.centerCustomerId}`, 'agent') : 0, results: [] });
}));
router.post('/postmessages', run(async (req, res, center) => {
  if (req.body.role !== 'user') return res.status(403).json({ error: 'Customer messages only' });
  const result = await center.append({ channel: 'ARMA', externalUserId: req.centerCustomerId,
    displayName: req.body.sender, text: req.body.message, attachmentNames: req.body.image || [],
    clientMessageId: req.body.clientMessageId,
    sender: { role: 'customer', id: req.centerCustomerId, name: req.body.sender } });
  res.status(201).json(center.legacyView(result.raw, await center.get(result.conversation.id)));
}));
module.exports = router;
