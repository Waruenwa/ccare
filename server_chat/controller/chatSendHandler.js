function createChatSendHandler({ parsePayload, resolveIdCard, unauthorized, save, uploadUrl, io, countUnread }) {
  return (socket) => async (data, acknowledge) => {
    const reply = (result) => {
      if (typeof acknowledge === 'function') acknowledge(result);
    };
    let persisted = false;
    try {
      const payload = parsePayload(data);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        socket.emit('error', 'Invalid payload');
        reply({ ok: false, error: 'รูปแบบข้อความไม่ถูกต้อง' });
        return;
      }
      const idCard = resolveIdCard(socket, payload.id_card);
      if (!idCard) {
        unauthorized(socket);
        reply({ ok: false, error: 'ไม่มีสิทธิ์ส่งข้อความนี้' });
        return;
      }
      payload.id_card = idCard;
      const message = await save(payload);
      persisted = true;
      if (message.image?.length) message.image = message.image.map(uploadUrl);
      // Success means saved, not delivered/read. Old apps may omit the callback.
      reply({ ok: true, message });
      io.emit('receiveMessage', JSON.stringify(message));
      io.emit('initialCountUserSU', { countDataSU: await countUnread() });
    } catch (_) {
      if (!persisted) reply({ ok: false, error: 'บันทึกข้อความไม่สำเร็จ' });
      // A notification failure must not turn an already committed send into a rejection.
      socket.emit('error', persisted ? 'Message saved; refresh history' : 'Error saving message');
    }
  };
}

module.exports = { createChatSendHandler };
