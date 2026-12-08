const center = require('./chat-center.service');
const { getPrisma } = require('../config/db');
const crypto = require('crypto');

async function sqlCase(conversationId) {
  const conversation = await getPrisma().conversation.findUnique({ where: { id: BigInt(conversationId) }, include: { lineContact: true } });
  if (!conversation) throw Object.assign(new Error('Conversation not found'), { statusCode: 404 });
  return conversation;
}
async function resolveCase(conversationId) {
  const conversation = await sqlCase(conversationId);
  const result = await center.syncLineCase(conversation);
  return { conversation, centerId: result.conversation.id };
}
const view = message => ({ ...message, sentByUserName: message.senderName,
  sentByUserId: null, lineEventId: null, lineMessageId: null });
async function save(input, role) {
  const { conversation, centerId } = await resolveCase(input.conversationId);
  const id = input.lineEventId || input.lineMessageId || input.clientMessageId || crypto.randomUUID();
  if (role === 'customer' && (input.lineEventId || input.lineMessageId)) {
    const archived = await center.request('line-message-lookup', { method: 'POST', body: { lineUserId: conversation.lineContact.lineUserId, eventId: id } });
    if (archived.exists) return { created: false, message: view(archived.message) };
  }
  const payload = { conversationId: centerId, text: input.body,
    clientMessageId: id, sourceEventId: input.lineEventId || input.lineMessageId,
    deliveryStatus: role === 'customer' ? 'SENT' : 'PENDING',
    providerMessages: input.providerMessages,
    sender: { role, id: role === 'customer' ? conversation.lineContact.lineUserId : input.sentByUserId || 'line-bot',
      name: role === 'customer' ? conversation.lineContact.displayName : input.sentByUserName || 'CCare' } };
  // The server has already authorized LINE agent writes against the SQL case.
  const result = await center.request('line-case-message', { method: 'POST', body: { ...payload,
    caseId: String(conversation.id), lineUserId: conversation.lineContact.lineUserId } });
  return { created: result.created, message: view(result.message) };
}
async function findByUser(lineUserId, limit = 1000, order = 'asc') {
  const result = await center.request(`line/${encodeURIComponent(lineUserId)}/messages?limit=${limit}&order=${order}`);
  return result.messages.map(view);
}
async function findByCase(id, limit = 1000) {
  const conversation = await sqlCase(id);
  // Conversation history remains available across closed service cases.
  return findByUser(conversation.lineContact.lineUserId, limit);
}
module.exports = {
  checkDuplicateLineEvent: async () => false, // The center's unique key enforces races atomically.
  saveInboundMessage: async input => (await save(input, 'customer')).message,
  saveInboundMessageIfNew: input => save(input, 'customer'),
  saveOutboundMessage: async input => (await save(input, 'agent')).message,
  saveAiOutboundMessage: async input => (await save(input, 'bot')).message,
  findMessagesByLineUserId: findByUser,
  findMessagesByConversationId: findByCase,
  findLatestMessagesByConversationId: async (id, limit = 20) => {
    const conversation = await sqlCase(id);
    return (await findByUser(conversation.lineContact.lineUserId, limit, 'desc')).reverse();
  },
};
