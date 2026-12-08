const express = require('express');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireCallCenterAgent } = require('../middleware/callcenter-role.middleware');
const center = require('../services/chat-center.service');
const schedule = require('../services/schedule.service');

const router = express.Router();
router.use(requireAuth, requireCallCenterAgent);
router.use(express.json({ limit: '1mb' }));
router.param('id', (req, res, next, id) => /^[a-f0-9]{24}$/i.test(id) ? next() : res.status(400).json({ error: 'Invalid conversation ID' }));
const run = callback => async (req, res, next) => {
  if (!center.enabled()) return res.status(503).json({ error: 'Chat Center is disabled' });
  try { await callback(req, res); }
  catch (error) { if (error.statusCode) res.status(error.statusCode).json({ error: error.message }); else next(error); }
};
const publicConversation = conv => { const { externalUserId, ...safe } = conv; return safe; };
const actor = req => ({ actorId: req.user.id });
router.get('/legacy/threads', run(async (req, res) => {
  const query = new URLSearchParams({ page: req.query.page || '1' });
  res.json(await center.request(`legacy/threads?${query}`, actor(req)));
}));
router.get('/legacy/threads/:id/messages', run(async (req, res) => {
  const query = new URLSearchParams(req.query.before ? { before: req.query.before } : {});
  res.json(await center.request(`legacy/threads/${req.params.id}/messages?${query}`, actor(req)));
}));
router.get('/work', async (req, res, next) => {
  if (!center.enabled()) return res.json({ conversations: [] });
  try {
    const batches = await Promise.all([
      'channel=ARMA&assigned=me&status=OPEN', 'channel=ARMA&assigned=unassigned&status=OPEN', 'channel=ARMA&assigned=me&status=CLOSED',
    ].map(async query => {
      const conversations = []; let page = 1, result;
      do { result = await center.request(`conversations?${query}&page=${page++}`, actor(req)); conversations.push(...result.conversations); } while (result.hasMore);
      return { conversations };
    }));
    const rows = batches.flatMap(result => result.conversations).filter(conv => conv.identityMapped !== false).map(conv => ({
      ...publicConversation(conv), conversationId: `ARMA:${conv.id}`, centerConversationId: conv.id,
      lastMessagePreview: conv.preview, lastMessageDirection: conv.lastSenderRole === 'customer' ? 'INBOUND' : 'OUTBOUND',
    }));
    res.json({ conversations: rows });
  } catch (error) { next(error); }
});
router.get('/conversations', run(async (req, res) => {
  const query = new URLSearchParams({ channel: req.query.channel === 'LINE' ? 'LINE' : 'ARMA',
    status: req.query.status === 'CLOSED' ? 'CLOSED' : 'OPEN', assigned: req.query.assigned || 'me', page: req.query.page || '1' });
  const result = await center.request(`conversations?${query}`, actor(req));
  res.json({ ...result, conversations: result.conversations.map(publicConversation) });
}));
router.get('/conversations/:id/messages', run(async (req, res) => {
  const query = new URLSearchParams(req.query.before ? { before: req.query.before } : {});
  res.json(await center.request(`conversations/${encodeURIComponent(req.params.id)}/messages?${query}`, actor(req)));
}));
router.get('/conversations/:id/legacy', run(async (req, res) => {
  const query = new URLSearchParams(req.query.before ? { before: req.query.before } : {});
  res.json(await center.request(`conversations/${encodeURIComponent(req.params.id)}/legacy?${query}`, actor(req)));
}));
router.post('/conversations/:id/assign', run(async (req, res) => {
  const current = await center.request(`conversations/${req.params.id}`, actor(req));
  if (current.conversation.channel === 'LINE') {
    req.params.lineUserId = current.conversation.externalUserId;
    return require('../controller/line.controller').assignConversation(req, res, error => { throw error; });
  }
  await schedule.updateAvailability({ employeeIdentifier: req.user.id, status: 'AVAILABLE' });
  const result = await center.request(`conversations/${req.params.id}/assign`, { ...actor(req), method: 'POST', body: { name: req.user.displayName || req.user.username } });
  res.json({ conversation: publicConversation(result.conversation) });
}));
router.post('/conversations/:id/close', run(async (req, res) => {
  const current = await center.request(`conversations/${req.params.id}`, actor(req));
  if (current.conversation.channel === 'LINE') {
    req.params.lineUserId = current.conversation.externalUserId;
    req.body = { status: 'CLOSED' };
    return require('../controller/line.controller').updateConversationStatus(req, res, error => { throw error; });
  }
  const result = await center.request(`conversations/${req.params.id}/close`, { ...actor(req), method: 'POST', body: {} });
  res.json({ conversation: publicConversation(result.conversation) });
}));
router.post('/conversations/:id/read', run(async (req, res) => {
  res.json(await center.request(`conversations/${req.params.id}/read`, { ...actor(req), method: 'POST', body: {} }));
}));
router.post('/conversations/:id/messages', run(async (req, res) => {
  const { conversation } = await center.request(`conversations/${req.params.id}`, actor(req));
  if (conversation.channel === 'LINE') {
    if (!conversation.serverCaseId) return res.status(409).json({ error: 'ลูกค้ายังไม่ได้เปิดเคสติดต่อเจ้าหน้าที่' });
    const sqlCase = await require('../config/db').getPrisma().conversation.findUnique({ where: { id: BigInt(conversation.serverCaseId) }, include: { lineContact: true } });
    if (!sqlCase || sqlCase.status !== 'OPEN' || sqlCase.assignedUserId !== req.user.id || sqlCase.lineContact.lineUserId !== conversation.externalUserId) return res.status(403).json({ error: 'Not the LINE case owner' });
    const result = await center.request('line-case-message', { method: 'POST', body: {
      conversationId: req.params.id, caseId: conversation.serverCaseId, lineUserId: conversation.externalUserId,
      text: req.body.text, attachmentNames: req.body.attachmentNames || [], clientMessageId: req.body.clientMessageId || crypto.randomUUID(),
      sender: { role: 'agent', id: req.user.id, name: req.user.displayName || req.user.username }, deliveryStatus: 'PENDING',
    } });
    await require('../model/conversation.model').updateConversationLastMessageAt(sqlCase.id);
    return res.status(201).json(result);
  }
  res.status(201).json(await center.request('messages', { ...actor(req), method: 'POST', body: {
    conversationId: req.params.id, text: req.body.text, attachmentNames: req.body.attachmentNames || [],
    clientMessageId: req.body.clientMessageId || crypto.randomUUID(),
    sender: { role: 'agent', id: req.user.id, name: req.user.displayName || req.user.username },
  } }));
}));
router.post('/conversations/:id/uploads', run(async (req, res) => {
  if (!String(req.get('content-type')).startsWith('multipart/form-data;')) return res.status(400).json({ error: 'Multipart upload required' });
  res.json(await center.request(`conversations/${req.params.id}/uploads`, { ...actor(req), method: 'POST', stream: req, contentType: req.get('content-type') }));
}));
module.exports = router;
