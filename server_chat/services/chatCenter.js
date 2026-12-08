const mongoose = require('mongoose');
const crypto = require('crypto');
const legacyReader = require('./legacyHistory');
const { ObjectId } = require('mongodb');

const fail = (status, message) => Object.assign(new Error(message), { status });
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const room = (customerId) => `arma:${hash(String(customerId))}`;
const enabled = () => process.env.CHAT_CENTER_ENABLED === 'true';

function createChatCenter(db, notify = () => {}) {
  const conversations = db.collection('conversations');
  const messages = db.collection('chat_messages_v2');
  const uploads = db.collection('chat_uploads_v2');
  const reads = db.collection('chat_reads_v2');
  const legacy = db.collection('create_chatusers');
  const inbox = db.collection('chat_line_inbox_v2');
  const objectId = (value) => {
    if (!/^[a-f0-9]{24}$/i.test(String(value))) throw fail(400, 'Invalid conversation ID');
    return new ObjectId(String(value));
  };
  const provider = (channel) => channel === 'LINE' ? (process.env.LINE_PROVIDER_ACCOUNT_ID || 'default') : 'arma';
  const identity = (input) => {
    const channel = String(input.channel || '').toUpperCase();
    const externalUserId = String(input.externalUserId || '').trim();
    if (!['ARMA', 'LINE'].includes(channel) || !externalUserId || externalUserId.length > 200) throw fail(400, 'Invalid channel identity');
    const providerAccountId = String(input.providerAccountId || provider(channel));
    return { channel, externalUserId, providerAccountId, activeKey: hash(JSON.stringify([channel, providerAccountId, externalUserId])) };
  };
  const fileUrl = (name) => `${(process.env.CHAT_FILE_PUBLIC_URL || process.env.URL || 'http://localhost:5700').replace(/\/+$/, '')}/upload/img/${encodeURIComponent(name)}`;
  const fileView = (file) => ({ ...file, url: file.storageKey ? fileUrl(file.storageKey) : null });
  const messageView = (doc) => ({
    id: String(doc._id), conversationId: String(doc.conversationId), source: 'v2',
    direction: doc.sender?.role === 'customer' ? 'INBOUND' : 'OUTBOUND',
    senderType: String(doc.sender?.role || '').toUpperCase(), senderName: doc.sender?.name || '',
    body: doc.text || '', messageType: doc.type || 'text',
    attachments: (doc.attachments || []).map(fileView), createdAt: doc.createdAt,
    deliveryStatus: doc.deliveryStatus || 'SENT', clientMessageId: doc.clientRequestId || null,
  });
  const conversationView = (doc) => ({
    id: String(doc._id), channel: doc.channel || 'ARMA', externalUserId: doc.externalUserId || null,
    identityMapped: Boolean(doc.externalUserId),
    displayName: doc.displayName || 'Customer', status: doc.status || 'OPEN',
    conversationMode: doc.conversationMode || 'HUMAN', assignedUserId: doc.assignedAgentId || null,
    assignedUserName: doc.assignedAgentName || null, topic: doc.topic || '', handoffReason: doc.handoffReason || '',
    lastMessageAt: doc.lastMessageAt || doc.openedAt, preview: doc.preview || '',
    lastSenderRole: doc.lastSenderRole || null,
    openedAt: doc.openedAt, closedAt: doc.closedAt, serverCaseId: doc.serverCaseId || null,
  });

  async function initialize() {
    if (process.env.CHAT_LEGACY_CUTOVER_AT && !Number.isFinite(Date.parse(process.env.CHAT_LEGACY_CUTOVER_AT))) throw fail(500, 'Invalid legacy cutover timestamp');
    // Existing v2 data is retained; no legacy messages are copied or deleted.
    await conversations.updateMany({ channel: { $exists: false } }, { $set: { channel: 'ARMA', providerAccountId: 'arma' } });
    await conversations.updateMany({ status: 'open' }, { $set: { status: 'OPEN' } });
    await conversations.updateMany({ status: 'closed' }, { $set: { status: 'CLOSED' } });
    await conversations.updateMany({ channel: 'ARMA', conversationMode: { $exists: false } }, { $set: { conversationMode: 'HUMAN' } });
    const imported = await conversations.find({ channel: 'ARMA', displayName: { $exists: false } }).toArray();
    for (const conv of imported) {
      const last = await messages.find({ conversationId: conv._id }).sort({ createdAt: -1, _id: -1 }).limit(1).next();
      const customer = await messages.find({ conversationId: conv._id, 'sender.role': 'customer' }).sort({ createdAt: -1, _id: -1 }).limit(1).next();
      await conversations.updateOne({ _id: conv._id }, { $set: { displayName: customer?.sender?.name || 'ARMA Customer',
        preview: last?.text || '', lastSenderRole: last?.sender?.role || null } });
    }
    await conversations.createIndex({ activeKey: 1 }, { unique: true, partialFilterExpression: { activeKey: { $type: 'string' } }, name: 'center_active_identity' });
    await conversations.createIndex({ channel: 1, lastMessageAt: -1, _id: -1 });
    await messages.createIndex({ conversationId: 1, createdAt: -1, _id: -1 });
    await messages.createIndex({ clientMessageId: 1 }, { unique: true, partialFilterExpression: { clientMessageId: { $type: 'string' } } });
    await uploads.createIndex({ filename: 1 }, { unique: true });
    await reads.createIndex({ conversationId: 1, readerId: 1 }, { unique: true });
    await inbox.createIndex({ eventKey: 1 }, { unique: true });
  }
  async function get(id) {
    const doc = await conversations.findOne({ _id: objectId(id) });
    if (!doc) throw fail(404, 'Conversation not found');
    return doc;
  }
  async function ensure(input) {
    const key = identity(input);
    // Adopt a previously created ARMA v2 room instead of losing its history.
    if (key.channel === 'ARMA') {
      const previous = await conversations.findOne({ channel: 'ARMA', externalUserId: key.externalUserId, status: { $in: ['OPEN', 'open'] }, activeKey: { $exists: false } }, { sort: { lastMessageAt: -1 } });
      if (previous) {
        try { await conversations.updateOne({ _id: previous._id }, { $set: { ...key, status: 'OPEN' } }); }
        catch (error) { if (error.code !== 11000) throw error; }
      }
    }
    const set = {};
    if (input.displayName) set.displayName = String(input.displayName).slice(0, 200);
    const insert = { ...key, customerId: key.externalUserId, status: 'OPEN',
      conversationMode: 'AI', assignedAgentId: null,
      openedAt: new Date(), lastMessageAt: new Date(), schemaVersion: 2 };
    // Avoid overlapping fields in $set/$setOnInsert.
    try {
      await conversations.updateOne({ activeKey: key.activeKey }, { $setOnInsert: insert, ...(Object.keys(set).length ? { $set: set } : {}) }, { upsert: true });
    } catch (error) { if (error.code !== 11000) throw error; }
    return conversations.findOne({ activeKey: key.activeKey });
  }
  async function registerUploads(files, ownerId, conversationId = null) {
    const result = [];
    for (const file of files) {
      const record = { filename: file.filename, ownerId, conversationId, originalFilename: file.originalname,
        storageKey: file.filename, mimeType: file.mimetype, sizeBytes: file.size, createdAt: new Date() };
      await uploads.updateOne({ filename: file.filename }, { $setOnInsert: record }, { upsert: true });
      result.push(fileView(record));
    }
    return result;
  }
  async function applyHandoff(conv, stored) {
    if (stored.handoffAction === 'REQUEST') {
      await conversations.updateOne({ _id: conv._id, status: 'OPEN', conversationMode: 'AI' },
        { $set: { conversationMode: 'DETAILS', handoffPromptMessageId: String(stored._id) } });
    } else if (stored.handoffAction === 'REASON') {
      await conversations.updateOne({ _id: conv._id, status: 'OPEN', conversationMode: 'DETAILS' },
        { $set: { conversationMode: 'HUMAN', handoffRequestedAt: stored.createdAt,
          handoffReason: stored.text, topic: require('./armaBot').intent(stored.text) || conv.topic || 'GENERAL',
          handoffMessageId: String(stored._id) } });
    }
  }
  async function append(input) {
    // Resolve an idempotent retry before opening another service case.
    if (input.clientMessageId && input.sender?.id) {
      const scope = input.conversationId ? await get(input.conversationId) : identity(input);
      const retryKey = hash(JSON.stringify([scope.channel, scope.providerAccountId, scope.externalUserId || scope.customerId,
        input.sender.role, String(input.sender.id), String(input.clientMessageId)]));
      const saved = await messages.findOne({ clientMessageId: retryKey });
      if (saved) {
        if (saved.text !== String(input.text || '').trim() || JSON.stringify(saved.attachments.map(file => file.storageKey)) !== JSON.stringify(input.attachmentNames || [])) throw fail(409, 'Request ID reused for different content');
        const previous = await get(String(saved.conversationId));
        await applyHandoff(previous, saved);
        await conversations.updateOne({ _id: previous._id, $or: [{ lastMessageAt: { $lte: saved.createdAt } }, { lastMessageAt: { $exists: false } }] },
          { $set: { lastMessageAt: saved.createdAt, preview: saved.text || 'ไฟล์แนบ', lastSenderRole: saved.sender.role } });
        return { created: false, message: messageView(saved), raw: saved, conversation: conversationView(await get(String(previous._id))) };
      }
    }
    const conv = input.conversationId ? await get(input.conversationId) : await ensure(input);
    if (conv.channel === 'ARMA' && !conv.externalUserId) throw fail(409, 'Existing v2 identity must be mapped before sending');
    if (conv.status !== 'OPEN') throw fail(409, 'Conversation is closed');
    const role = input.sender?.role;
    if (!['customer', 'agent', 'bot', 'system'].includes(role)) throw fail(400, 'Invalid sender');
    const senderId = String(input.sender.id || '');
    if (!senderId) throw fail(400, 'Sender ID required');
    const text = String(input.text || '').trim();
    if (text.length > 20000) throw fail(400, 'Message too long');
    if (conv.channel === 'LINE' && !input.providerMessages && text.length > 5000) throw fail(400, 'LINE text must not exceed 5000 characters');
    const attachmentNames = input.attachmentNames || [];
    if (!Array.isArray(attachmentNames) || attachmentNames.length > 10) throw fail(400, 'Invalid attachments');
    const attachments = [];
    for (const filename of attachmentNames) {
      const file = await uploads.findOne({ filename: String(filename), ownerId: senderId });
      if (!file || (file.conversationId && file.conversationId !== String(conv._id))) throw fail(403, 'Attachment does not belong to this sender or room');
      attachments.push({ storageKey: file.filename, filename: file.originalFilename, mimeType: file.mimeType, sizeBytes: file.sizeBytes });
    }
    if (!text && !attachments.length) throw fail(400, 'Empty message');
    const requestId = String(input.clientMessageId || crypto.randomUUID());
    if (requestId.length > 300) throw fail(400, 'Invalid request ID');
    const dedupKey = hash(JSON.stringify([conv.channel, conv.providerAccountId, conv.externalUserId || conv.customerId, role, senderId, requestId]));
    const record = { _id: new ObjectId(), conversationId: conv._id, channel: conv.channel, customerId: conv.customerId,
      sender: { role, id: senderId, name: String(input.sender.name || '').slice(0, 200) },
      type: attachments.length ? (text ? 'mixed' : 'file') : 'text', text, attachments,
      clientMessageId: dedupKey, clientRequestId: requestId,
      ...(conv.channel === 'ARMA' && role === 'customer' && ['AI', 'DETAILS'].includes(conv.conversationMode) ? { aiStatus: 'PENDING' } : {}),
      ...(conv.channel === 'ARMA' && role === 'customer' ? { handoffAction:
        conv.conversationMode === 'DETAILS' && text ? 'REASON' :
        conv.conversationMode === 'AI' && require('./armaBot').intent(text) === 'HUMAN' ? 'REQUEST' : null } : {}),
      sourceEventId: input.sourceEventId || null,
      deliveryStatus: input.deliveryStatus || 'SENT', providerMessages: input.providerMessages || null,
      dispatchKey: crypto.randomUUID(), deliveryAttempts: 0,
      deliveryNextAt: new Date(), createdAt: new Date() };
    let created = true;
    let stored = record;
    try { await messages.insertOne(record); }
    catch (error) {
      if (error.code !== 11000) throw error;
      stored = await messages.findOne({ clientMessageId: dedupKey });
      if (!stored || stored.text !== text || JSON.stringify(stored.attachments) !== JSON.stringify(attachments)) throw fail(409, 'Request ID reused for different content');
      created = false;
    }
    // Repairable on idempotent retry, including a crash after the message insert.
    await conversations.updateOne({ _id: conv._id, $or: [
      { lastMessageAt: { $lte: stored.createdAt } }, { lastMessageAt: { $exists: false } },
    ] }, { $set: { lastMessageAt: stored.createdAt, preview: stored.text || 'ไฟล์แนบ',
      lastSenderRole: stored.sender.role } });
    // Replayable after a crash between saving the message and changing state.
    await applyHandoff(conv, stored);
    if (created) notify(conv, stored);
    return { created, message: messageView(stored), raw: stored, conversation: conversationView(await get(String(conv._id))) };
  }
  function pageFilter(before) {
    if (!before) return {};
    try {
      const parsed = JSON.parse(Buffer.from(String(before), 'base64url').toString());
      if (!Number.isFinite(Date.parse(parsed.at))) throw new Error();
      return { $or: [{ createdAt: { $lt: new Date(parsed.at) } }, { createdAt: new Date(parsed.at), _id: { $lt: objectId(parsed.id) } }] };
    } catch (_) { throw fail(400, 'Invalid cursor'); }
  }
  async function history(id, before, limit = 50) {
    await get(id);
    const count = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const rows = await messages.find({ conversationId: objectId(id), ...pageFilter(before) }).sort({ createdAt: -1, _id: -1 }).limit(count + 1).toArray();
    const visible = rows.slice(0, count), last = visible[visible.length - 1];
    return { messages: visible.map(messageView).reverse(), nextCursor: rows.length > count ? Buffer.from(JSON.stringify({ at: last.createdAt, id: last._id })).toString('base64url') : null };
  }
  async function list({ channel, assigned, actorId, status = 'OPEN', page = 1 }) {
    const filter = { channel: String(channel || 'ARMA').toUpperCase() };
    if (status !== 'ALL') filter.status = status;
    if (assigned === 'me') filter.assignedAgentId = actorId;
    else if (assigned === 'unassigned') Object.assign(filter, { assignedAgentId: null, conversationMode: 'HUMAN' });
    // Queue and own work only. Never expose other agents' assigned rooms.
    filter.$or = [{ assignedAgentId: actorId }, { assignedAgentId: null }];
    const rows = await conversations.find(filter).sort({ lastMessageAt: -1, _id: -1 }).skip((Math.max(Number(page) || 1, 1) - 1) * 30).limit(31).toArray();
    return { conversations: rows.slice(0, 30).map(conversationView), hasMore: rows.length > 30 };
  }
  async function assign(id, actor) {
    if (!(await get(id)).externalUserId) throw fail(409, 'ต้องผูกตัวตนช่องทางของข้อมูล v2 เดิมก่อนรับงาน');
    const doc = await conversations.findOneAndUpdate({ _id: objectId(id), channel: 'ARMA', status: 'OPEN', conversationMode: 'HUMAN',
      $or: [{ assignedAgentId: null }, { assignedAgentId: actor.id }] },
      { $set: { assignedAgentId: actor.id, assignedAgentName: actor.name, assignedAt: new Date(), conversationMode: 'HUMAN' } }, { returnDocument: 'after' });
    if (!doc) throw fail(409, 'Conversation already assigned or closed');
    await append({ conversationId: id, text: `คุณ${actor.name || 'เจ้าหน้าที่'} พร้อมให้บริการค่ะ`,
      clientMessageId: `staff-ready:${id}`, sender: { role: 'system', id: 'staff-ready', name: actor.name || 'เจ้าหน้าที่' } });
    return conversationView(doc);
  }
  async function close(id, actorId) {
    if (!actorId) throw fail(403, 'Actor required');
    const doc = await conversations.findOneAndUpdate({ _id: objectId(id), channel: 'ARMA', status: 'OPEN', assignedAgentId: actorId },
      { $set: { status: 'CLOSED', closedAt: new Date() }, $unset: { activeKey: '' } }, { returnDocument: 'after' });
    if (!doc) throw fail(403, 'Only the case owner may close this room');
    return conversationView(doc);
  }
  async function markRead(id, readerId) {
    const conv = await get(id);
    const newest = await messages.find({ conversationId: objectId(id) }).sort({ createdAt: -1, _id: -1 }).limit(1).next();
    if (newest) await reads.updateOne({ conversationId: objectId(id), readerId }, { $max: { lastReadMessageId: newest._id }, $set: { readAt: new Date() } }, { upsert: true });
    if (conv.channel === 'ARMA') {
      const io = require('../store/chatIo').getIo();
      if (io) {
        const staff = await reads.find({ conversationId: conv._id, readerId: /^staff:/ }).sort({ lastReadMessageId: -1 }).limit(1).next();
        const readSU = await messages.countDocuments({ conversationId: conv._id, 'sender.role': 'customer', ...(staff ? { _id: { $gt: staff.lastReadMessageId } } : {}) });
        const card = conv.externalUserId || conv.customerId;
        const readSA = await unread(id, `customer:${card}`, 'agent');
        io.to(room(card)).emit('initialUsers', [{ _id: card, readSU, readSA }]);
      }
    }
    return { ok: true };
  }
  async function unread(id, readerId, role) {
    const cursor = await reads.findOne({ conversationId: objectId(id), readerId });
    return messages.countDocuments({ conversationId: objectId(id), 'sender.role': role, ...(cursor ? { _id: { $gt: cursor.lastReadMessageId } } : {}) });
  }
  const legacyOptions = extra => ({ cutover: process.env.CHAT_LEGACY_CUTOVER_AT, ...extra });
  async function legacyThreads(page = 1) {
    const offset = (Math.max(Number(page) || 1, 1) - 1) * 30;
    const rows = await legacy.aggregate([
      ...legacyReader.stages(legacyOptions()),
      { $match: { id_card: { $type: 'string', $regex: '^\\d{13}$' }, _legacyId: { $regex: '^[a-f0-9]{24}$', $options: 'i' } } },
      { $sort: legacyReader.sort },
      { $group: { _id: '$id_card', last: { $first: '$$ROOT' } } },
      { $sort: { 'last._legacyAt': -1, 'last._legacyId': -1 } },
      { $skip: offset }, { $limit: 31 },
    ]).toArray();
    return { conversations: rows.slice(0, 30).map(({ last }) => ({
      id: last._legacyId, channel: 'ARMA', source: 'legacy', displayName: last.sender || 'ลูกค้า ARMA',
      preview: last.message || 'ไฟล์แนบ', lastMessageAt: last._legacyAt, status: 'HISTORY', identityMapped: false,
    })), hasMore: rows.length > 30, readOnly: true };
  }
  async function legacyThreadHistory(id, before) {
    objectId(id);
    const [anchor] = await legacy.aggregate(legacyReader.stages(legacyOptions({ anchorId: id }))).toArray();
    if (!anchor || !/^\d{13}$/.test(anchor.id_card)) throw fail(404, 'History not found');
    return legacyHistory(anchor.id_card, before);
  }
  async function legacyHistory(customerId, before, limit = 50) {
    const rows = await legacy.aggregate([
      ...legacyReader.stages(legacyOptions({ customerId, before })),
      { $sort: legacyReader.sort }, { $limit: limit + 1 },
    ]).toArray();
    const selected = rows.slice(0, limit), last = selected[selected.length - 1];
    return { messages: selected.map(row => ({ id: `legacy:${row._id}`, source: 'legacy',
      direction: row.role === 'user' ? 'INBOUND' : 'OUTBOUND', body: row.message || '', senderName: row.nameadmin || row.sender || '',
      createdAt: row._legacyAt, attachments: (row.image || []).filter(x => typeof x === 'string').map(name => ({ filename: name, url: fileUrl(name) })) })).reverse(),
      nextCursor: rows.length > limit ? legacyReader.cursor(last) : null };
  }
  function legacyView(doc, conv) {
    const files = (doc.attachments || []).map(file => fileUrl(file.storageKey || file.filename));
    return { _id: String(doc._id), conversationId: String(doc.conversationId), clientMessageId: doc.clientRequestId || null,
      sender: doc.sender?.name || '', message: doc.text || '', reciever: 'admin',
      type: files.length ? 'file' : 'text', role: doc.sender?.role === 'customer' ? 'user' : 'admin',
      senderType: doc.sender?.role, conversationMode: conv.conversationMode, topic: conv.topic || '',
      id_card: conv.externalUserId || conv.customerId, nameadmin: doc.sender?.role === 'agent' ? doc.sender.name : null,
      status_read: doc.sender?.role === 'customer' ? (doc.readByStaff ? 'RA' : 'SU') : (doc.readByCustomer ? 'RU' : 'SA'), status_connect: 'U',
      status_end: conv.status === 'CLOSED' ? 'END' : conv.assignedAgentId ? 'N' : 'Y',
      image: files, createdAt: doc.createdAt };
  }
  async function mobileHistory(customerId, page = 1, limit = 20, anchor = null) {
    const convs = await conversations.find({ channel: 'ARMA', externalUserId: customerId }).project({ _id: 1 }).toArray();
    const filter = { conversationId: { $in: convs.map(x => x._id) } };
    let historyAnchor = anchor;
    if (!historyAnchor) {
      const newest = await messages.find(filter).sort({ createdAt: -1, _id: -1 }).limit(1).next();
      historyAnchor = Buffer.from(JSON.stringify({ at: newest?.createdAt || new Date(), id: newest?._id || '000000000000000000000000' })).toString('base64url');
    }
    const bounds = pageFilter(historyAnchor);
    bounds.$or[1]._id.$lte = bounds.$or[1]._id.$lt;
    delete bounds.$or[1]._id.$lt;
    Object.assign(filter, bounds);
    const size = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * size;
    const totalNew = await messages.countDocuments(filter);
    const oldStages = legacyReader.stages(legacyOptions({ customerId }));
    const [oldCount] = await legacy.aggregate([...oldStages, { $count: 'total' }]).toArray();
    const totalOld = oldCount?.total || 0;
    const newRows = skip < totalNew ? await messages.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(size).toArray() : [];
    const oldRows = newRows.length < size ? await legacy.aggregate([...oldStages, { $sort: legacyReader.sort }, { $skip: Math.max(skip - totalNew, 0) }, { $limit: size - newRows.length }]).toArray() : [];
    const latest = await conversations.findOne({ channel: 'ARMA', externalUserId: customerId }, { sort: { lastMessageAt: -1 } });
    const cursors = await reads.find({ conversationId: { $in: convs.map(x => x._id) } }).toArray();
    for (const doc of newRows) {
      const related = cursors.filter(cursor => String(cursor.conversationId) === String(doc.conversationId));
      doc.readByStaff = related.some(cursor => cursor.readerId.startsWith('staff:') && String(cursor.lastReadMessageId) >= String(doc._id));
      doc.readByCustomer = related.some(cursor => cursor.readerId === `customer:${customerId}` && String(cursor.lastReadMessageId) >= String(doc._id));
    }
    return { page: Math.max(Number(page) || 1, 1), limit: size, totalMessages: totalNew + totalOld,
      totalPages: Math.ceil((totalNew + totalOld) / size), historyAnchor,
      messages: [...newRows.map(doc => legacyView(doc, latest || { customerId })), ...oldRows.map(doc => ({ ...legacyReader.clean(doc), _id: `legacy:${doc._id}`, image: (doc.image || []).map(fileUrl) }))] };
  }
  return { initialize, get, ensure, append, applyHandoff, list, history, legacyHistory, legacyThreads, legacyThreadHistory, registerUploads, assign, close, markRead, unread,
    mobileHistory, legacyView, messageView, conversationView, messages, conversations, inbox, room };
}

let instance;
function getCenter() {
  if (!instance) instance = createChatCenter(mongoose.connection.db, (conv, message) => {
    const io = require('../store/chatIo').getIo();
    if (io && conv.channel === 'ARMA') io.to(room(conv.externalUserId || conv.customerId)).emit('receiveMessage', JSON.stringify(instance.legacyView(message, conv)));
  });
  return instance;
}
module.exports = { createChatCenter, getCenter, enabled, room, fail };
