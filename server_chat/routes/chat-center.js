const express = require('express');
const crypto = require('crypto');
const { getCenter, enabled, fail } = require('../services/chatCenter');
const upload = require('../middleware/image');

const router = express.Router();
function matches(left, right) {
  if (!left || !right) return false;
  const a = Buffer.from(left), b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
router.use('/api/internal/chat', (req, res, next) => {
  if (!enabled()) return res.status(503).json({ error: 'Chat Center is disabled' });
  const token = req.get('x-chat-center-token');
  req.centerCaller = matches(token, process.env.CHAT_CENTER_INTERNAL_TOKEN) ? 'core'
    : matches(token, process.env.CHAT_CENTER_LINE_TOKEN) ? 'line' : null;
  if (!req.centerCaller) return res.status(401).json({ error: 'Unauthorized' });
  return next();
});
const run = (handler) => async (req, res) => {
  try { await handler(req, res, getCenter()); }
  catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Chat Center request failed' }); }
};
router.get('/api/internal/chat/legacy/threads', run(async (req, res, center) => {
  coreOnly(req);
  if (!req.get('x-chat-actor-id')) throw fail(403, 'Actor required');
  res.json(await center.legacyThreads(req.query.page));
}));
router.get('/api/internal/chat/legacy/threads/:id/messages', run(async (req, res, center) => {
  coreOnly(req);
  if (!req.get('x-chat-actor-id')) throw fail(403, 'Actor required');
  res.json(await center.legacyThreadHistory(req.params.id, req.query.before));
}));
function coreOnly(req) { if (req.centerCaller !== 'core') throw fail(403, 'Core service required'); }
function staffAccess(conv, req, write = false) {
  coreOnly(req);
  const actor = req.get('x-chat-actor-id');
  if (!actor || (write ? conv.assignedAgentId !== actor : conv.assignedAgentId && conv.assignedAgentId !== actor)) throw fail(403, 'No access to this conversation');
  return actor;
}
router.post('/api/internal/chat/resolve', run(async (req, res, center) => {
  if (req.centerCaller === 'line' && req.body.channel !== 'LINE') throw fail(403, 'LINE scope only');
  const conv = await center.ensure(req.body);
  res.json({ conversation: center.conversationView(conv) });
}));
router.get('/api/internal/chat/conversations', run(async (req, res, center) => {
  coreOnly(req);
  if (!req.get('x-chat-actor-id')) throw fail(403, 'Actor required');
  res.json(await center.list({ ...req.query, actorId: req.get('x-chat-actor-id') }));
}));
router.get('/api/internal/chat/conversations/:id', run(async (req, res, center) => {
  const conv = await center.get(req.params.id);
  if (req.centerCaller === 'line') { if (conv.channel !== 'LINE') throw fail(403, 'LINE scope only'); }
  else if (req.get('x-chat-actor-id')) staffAccess(conv, req);
  res.json({ conversation: center.conversationView(conv) });
}));
router.get('/api/internal/chat/conversations/:id/messages', run(async (req, res, center) => {
  const conv = await center.get(req.params.id);
  if (req.centerCaller === 'line') { if (conv.channel !== 'LINE') throw fail(403, 'LINE scope only'); }
  else if (req.get('x-chat-actor-id')) staffAccess(conv, req);
  res.json(await center.history(req.params.id, req.query.before, req.query.limit));
}));
router.get('/api/internal/chat/conversations/:id/legacy', run(async (req, res, center) => {
  const conv = await center.get(req.params.id);
  staffAccess(conv, req);
  if (conv.channel !== 'ARMA') return res.json({ messages: [], nextCursor: null });
  if (!conv.externalUserId) return res.json({ messages: [], nextCursor: null });
  res.json(await center.legacyHistory(conv.externalUserId, req.query.before));
}));
router.post('/api/internal/chat/messages', run(async (req, res, center) => {
  let conv;
  if (req.body.conversationId) conv = await center.get(req.body.conversationId);
  if (req.centerCaller === 'line') {
    if ((conv?.channel || req.body.channel) !== 'LINE' || !['customer', 'bot', 'system'].includes(req.body.sender?.role)) throw fail(403, 'LINE scope only');
  } else if (req.body.sender?.role === 'agent') {
    if (!conv) throw fail(400, 'Conversation required');
    const actor = staffAccess(conv, req, true);
    if (req.body.sender.id !== actor) throw fail(403, 'Sender mismatch');
  }
  const result = await center.append(req.body);
  const { raw, ...publicResult } = result;
  res.status(result.created ? 201 : 200).json(publicResult);
}));
router.post('/api/internal/chat/conversations/:id/assign', run(async (req, res, center) => {
  coreOnly(req);
  const actor = req.get('x-chat-actor-id');
  if (!actor) throw fail(403, 'Actor required');
  res.json({ conversation: await center.assign(req.params.id, { id: actor, name: req.body.name }) });
}));
router.post('/api/internal/chat/conversations/:id/close', run(async (req, res, center) => {
  coreOnly(req);
  res.json({ conversation: await center.close(req.params.id, req.get('x-chat-actor-id')) });
}));
router.post('/api/internal/chat/conversations/:id/read', run(async (req, res, center) => {
  const actor = staffAccess(await center.get(req.params.id), req);
  res.json(await center.markRead(req.params.id, `staff:${actor}`));
}));
// Only the core can mirror SQL LINE case metadata. LINE adapters cannot assign agents.
router.post('/api/internal/chat/line-case', run(async (req, res, center) => {
  coreOnly(req);
  let conv = await center.conversations.findOne({ channel: 'LINE', serverCaseId: String(req.body.caseId) });
  if (!conv) {
    if (req.body.status === 'CLOSED') return res.json({ conversation: null });
    conv = await center.ensure({ channel: 'LINE', externalUserId: req.body.lineUserId, displayName: req.body.displayName });
  }
  const patch = { serverCaseId: String(req.body.caseId), conversationMode: req.body.conversationMode || 'HUMAN',
    assignedAgentId: req.body.assignedUserId || null, assignedAgentName: req.body.assignedUserName || null,
    status: req.body.status || 'OPEN' };
  if (patch.status === 'CLOSED') patch.closedAt = new Date();
  await center.conversations.updateOne({ _id: conv._id }, { $set: patch, ...(patch.status === 'CLOSED' ? { $unset: { activeKey: '' } } : {}) });
  res.json({ conversation: center.conversationView({ ...conv, ...patch }) });
}));
router.get('/api/internal/chat/line/:userId/messages', run(async (req, res, center) => {
  coreOnly(req);
  const convs = await center.conversations.find({ channel: 'LINE', externalUserId: req.params.userId }).project({ _id: 1 }).toArray();
  const filter = { conversationId: { $in: convs.map(x => x._id) } };
  const order = req.query.order === 'desc' ? -1 : 1;
  const limit = Math.min(Math.max(Number(req.query.limit) || 1000, 1), 1000);
  const rows = await center.messages.find(filter).sort({ createdAt: order, _id: order }).limit(limit).toArray();
  res.json({ messages: rows.map(center.messageView) });
}));
router.post('/api/internal/chat/line-case-message', run(async (req, res, center) => {
  coreOnly(req);
  const conv = await center.get(req.body.conversationId);
  if (conv.channel !== 'LINE' || String(conv.serverCaseId) !== String(req.body.caseId) || conv.externalUserId !== req.body.lineUserId) throw fail(403, 'Case mapping mismatch');
  if (req.body.sender?.role === 'agent' && conv.assignedAgentId !== req.body.sender.id) throw fail(403, 'Not the case owner');
  const { raw, ...result } = await center.append(req.body);
  res.status(result.created ? 201 : 200).json(result);
}));
router.post('/api/internal/chat/deliveries/claim', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE worker required');
  await center.messages.updateMany({ channel: 'LINE', deliveryStatus: { $in: ['PENDING', 'SENDING'] }, $or: [
    { createdAt: { $lte: new Date(Date.now() - 23 * 3600000) } },
    { deliveryAttempts: { $gte: 5 }, leaseUntil: { $lt: new Date() } },
  ] }, { $set: { deliveryStatus: 'FAILED', deliveryError: 'Delivery retry limit or age exceeded' } });
  const now = new Date(), lease = crypto.randomUUID();
  const doc = await center.messages.findOneAndUpdate({ channel: 'LINE', deliveryAttempts: { $lt: 5 },
    createdAt: { $gt: new Date(Date.now() - 23 * 3600000) },
    $or: [{ deliveryStatus: 'PENDING', deliveryNextAt: { $lte: now } }, { deliveryStatus: 'SENDING', leaseUntil: { $lt: now } }] },
    { $set: { deliveryStatus: 'SENDING', deliveryLease: lease, leaseUntil: new Date(Date.now() + 60000) }, $inc: { deliveryAttempts: 1 } },
    { sort: { createdAt: 1 }, returnDocument: 'after' });
  if (!doc) return res.json({ delivery: null });
  const conv = await center.get(String(doc.conversationId));
  res.json({ delivery: { ...center.messageView(doc), providerMessages: doc.providerMessages,
    target: conv.externalUserId, retryKey: doc.dispatchKey, lease } });
}));
router.post('/api/internal/chat/line-events', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE adapter required');
  const event = req.body.event;
  if (!event?.source?.userId || !event.type) return res.json({ accepted: false });
  const eventKey = event.webhookEventId || event.message?.id || crypto.createHash('sha256').update(JSON.stringify(event)).digest('hex');
  await center.inbox.updateOne({ eventKey }, { $setOnInsert: { eventKey, event, status: 'PENDING', attempts: 0, createdAt: new Date() } }, { upsert: true });
  res.json({ accepted: true });
}));
router.post('/api/internal/chat/line-events/claim', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE worker required');
  await center.inbox.updateMany({ status: 'PROCESSING', attempts: { $gte: 5 }, leaseUntil: { $lt: new Date() } }, { $set: { status: 'FAILED', lastError: 'Event retry limit exceeded' } });
  const lease = crypto.randomUUID();
  const doc = await center.inbox.findOneAndUpdate({ attempts: { $lt: 5 }, $or: [
    { status: 'PENDING' }, { status: 'PROCESSING', leaseUntil: { $lt: new Date() } },
  ] }, { $set: { status: 'PROCESSING', lease, leaseUntil: new Date(Date.now() + 120000) }, $inc: { attempts: 1 } },
  { returnDocument: 'after', sort: { createdAt: 1 } });
  res.json({ item: doc ? { eventKey: doc.eventKey, event: doc.event, lease } : null });
}));
router.post('/api/internal/chat/line-events/result', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE worker required');
  const doc = await center.inbox.findOne({ eventKey: req.body.eventKey, lease: req.body.lease, status: 'PROCESSING' });
  if (!doc) throw fail(409, 'Inbox lease expired');
  await center.inbox.updateOne({ _id: doc._id, lease: req.body.lease }, { $set: {
    status: req.body.ok ? 'DONE' : doc.attempts < 5 ? 'PENDING' : 'FAILED',
    lastError: req.body.ok ? null : String(req.body.error || 'Event handling failed').slice(0, 200),
  }, $unset: { lease: '', leaseUntil: '' } });
  res.json({ ok: true });
}));
router.post('/api/internal/chat/direct-result', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE adapter required');
  const { ObjectId } = require('mongodb');
  if (!/^[a-f0-9]{24}$/i.test(req.body.id)) throw fail(400, 'Invalid message ID');
  await center.messages.updateOne({ _id: new ObjectId(req.body.id), channel: 'LINE', deliveryStatus: 'DIRECT' },
    { $set: { deliveryStatus: req.body.ok ? 'SENT' : 'UNKNOWN' } });
  res.json({ ok: true });
}));
router.post('/api/internal/chat/deliveries/:id/result', run(async (req, res, center) => {
  if (req.centerCaller !== 'line') throw fail(403, 'LINE worker required');
  const { ObjectId } = require('mongodb');
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw fail(400, 'Invalid delivery ID');
  const doc = await center.messages.findOne({ _id: new ObjectId(req.params.id), deliveryStatus: 'SENDING', deliveryLease: req.body.lease });
  if (!doc) throw fail(409, 'Delivery lease expired');
  const success = req.body.ok === true;
  const retry = !success && req.body.retryable === true && doc.deliveryAttempts < 5;
  await center.messages.updateOne({ _id: doc._id, deliveryLease: req.body.lease }, { $set: {
    deliveryStatus: success ? 'SENT' : retry ? 'PENDING' : 'FAILED',
    deliveryNextAt: new Date(Date.now() + Math.min(300000, 2000 * 2 ** doc.deliveryAttempts)),
    deliveryError: success ? null : String(req.body.error || 'Provider send failed').slice(0, 300),
  }, $unset: { deliveryLease: '', leaseUntil: '' } });
  res.json({ ok: true });
}));
router.post('/api/internal/chat/conversations/:id/uploads', (req, res, next) => {
  getCenter().get(req.params.id).then(conv => {
    staffAccess(conv, req, true); req.centerUploadOwner = req.get('x-chat-actor-id'); next();
  }).catch(error => res.status(error.status || 500).json({ error: error.message }));
}, upload, run(async (req, res, center) => {
  res.json({ attachments: await center.registerUploads(req.files || [], req.centerUploadOwner, req.params.id) });
}));
module.exports = router;
router.post('/api/internal/chat/line-message-lookup', run(async (req, res, center) => {
  if (!['line', 'core'].includes(req.centerCaller)) throw fail(403, 'LINE adapter required');
  const existing = await center.messages.findOne({ channel: 'LINE', sourceEventId: req.body.eventId,
    'sender.role': 'customer', 'sender.id': req.body.lineUserId });
  res.json({ exists: Boolean(existing), message: existing ? center.messageView(existing) : null });
}));
router.post('/api/internal/chat/provider-upload/:lineUserId', (req, res, next) => {
  if (req.centerCaller !== 'line') return res.status(403).json({ error: 'LINE adapter required' });
  next();
}, upload, run(async (req, res, center) => {
  res.json({ attachments: await center.registerUploads(req.files || [], req.params.lineUserId) });
}));
