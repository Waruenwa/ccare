const { getCenter, room } = require('../services/chatCenter');
const { normalizeIdCard, isValidIdCard } = require('../middleware/auth');
function registerCenterSocket(io) {
  io.on('connection', socket => {
    const customerId = normalizeIdCard(socket.data?.user?.id_card);
    if (!isValidIdCard(customerId)) { socket.disconnect(true); return; }
    socket.join(room(customerId));
    const parse = data => typeof data === 'string' ? JSON.parse(data) : data || {};
    const handler = (callback) => async (data, ack) => {
      try {
        const payload = parse(data);
        const candidate = payload.id_card || payload.CardID;
        if (candidate && normalizeIdCard(candidate) !== customerId) throw Object.assign(new Error('Forbidden'), { status: 403 });
        await callback(payload, ack);
      } catch (error) {
        if (typeof ack === 'function') ack({ ok: false, error: error.status ? error.message : 'Chat request failed' });
        else socket.emit('error', error.status ? error.message : 'Chat request failed');
      }
    };
    socket.on('sendMessage', handler(async (data, ack) => {
      if (data.role !== 'user') throw Object.assign(new Error('Customer messages only'), { status: 403 });
      const center = getCenter();
      const result = await center.append({ channel: 'ARMA', externalUserId: customerId, displayName: data.sender,
        text: data.message, attachmentNames: data.image || [], clientMessageId: data.clientMessageId,
        sender: { role: 'customer', id: customerId, name: data.sender } });
      const saved = center.legacyView(result.raw, await center.get(result.conversation.id));
      if (typeof ack === 'function') ack({ ok: true, message: saved });
    }));
    socket.on('viewsMessageUser', handler(async data => {
      const result = await getCenter().mobileHistory(customerId, data.Page || 1, data.Limit || 20);
      socket.emit('initialMessagesUser', result.messages);
    }));
    socket.on('read-user', handler(async () => {
      const center = getCenter(), conv = await center.conversations.findOne({ channel: 'ARMA', externalUserId: customerId }, { sort: { lastMessageAt: -1 } });
      if (!conv) return;
      await center.markRead(String(conv._id), `customer:${customerId}`);
    }));
    socket.on('getStatusRead', handler(async () => {
      const center = getCenter(), conv = await center.conversations.findOne({ channel: 'ARMA', externalUserId: customerId }, { sort: { lastMessageAt: -1 } });
      socket.emit('initialRead', { countSA: conv ? await center.unread(String(conv._id), `customer:${customerId}`, 'agent') : 0 });
    }));
    socket.on('user_online', handler(async () => {}));
    socket.on('user_offline', handler(async () => {}));
    // Work hours are a business policy, not a client-authored admin message.
    socket.on('Timeout', () => socket.emit('outOfWorkingHours', null));
  });
}
module.exports = { registerCenterSocket };
