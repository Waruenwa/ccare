const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
const { createChatCenter } = require('../services/chatCenter');
const { createArmaBot } = require('../services/armaBot');

test('ARMA welcome is UI-only, bot replies persist, reason is required before queue and staff acceptance is announced once', async () => {
  const client = await new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 4000 }).connect();
  const db = client.db(`ccare_bot_test_${crypto.randomBytes(6).toString('hex')}`);
  try {
    const center = createChatCenter(db); await center.initialize();
    let calls = 0;
    const bot = createArmaBot(center, { chat: async ({ messages }) => {
      calls++; assert.ok(messages[0].content.includes('น้อง C'));
      assert.ok(messages.every(m => !m.content.includes('9999999999999')));
      return 'น้อง C ยินดีช่วยค่ะ รบกวนอธิบายเพิ่มเติมได้ไหมคะ';
    } });
    await Promise.all([bot.start('9999999999999', 'Test'), bot.start('9999999999999', 'Test')]);
    assert.equal(await center.messages.countDocuments({}), 0);
    const conv = await center.conversations.findOne({ externalUserId: '9999999999999' });
    assert.equal(conv.conversationMode, 'AI');
    assert.equal((await center.list({ assigned: 'unassigned', actorId: 'staff' })).conversations.length, 0);
    await assert.rejects(center.assign(String(conv._id), { id: 'staff' }), { status: 409 });
    const send = (text, key) => center.append({ channel: 'ARMA', externalUserId: '9999999999999', text,
      clientMessageId: key, sender: { role: 'customer', id: '9999999999999', name: 'Test' } });
    const question = await send('ช่วยอธิบายบริการหน่อย', 'q1');
    await Promise.all([bot.tick(), bot.tick()]);
    assert.equal(calls, 1);
    await send('ช่วยอธิบายบริการหน่อย', 'q1'); await bot.tick();
    assert.equal(calls, 1);
    assert.equal(await center.messages.countDocuments({ clientRequestId: `reply:${question.raw._id}` }), 1);
    await send('ชำระเงิน', 'payment'); await bot.tick();
    assert.equal((await bot.session('9999999999999')).topic, 'PAYMENT');
    await send('ขอเอกสาร', 'docs'); await bot.tick();
    assert.equal((await bot.session('9999999999999')).topic, 'DOCUMENT');
    await send('ขอคุยกับเจ้าหน้าที่', 'human'); await bot.tick();
    assert.equal((await bot.session('9999999999999')).mode, 'DETAILS');
    assert.equal((await center.list({ assigned: 'unassigned', actorId: 'staff' })).conversations.length, 0);
    await assert.rejects(center.assign(String(conv._id), { id: 'staff' }), { status: 409 });
    assert.equal(await center.messages.countDocuments({ text: /กรุณาพิมพ์เรื่อง/ }), 1);
    // Opening again must preserve the reason-entry step.
    assert.equal((await bot.start('9999999999999', 'Test')).mode, 'DETAILS');
    await send('ต้องการขอใบเสร็จเดือนนี้', 'reason'); await bot.tick();
    assert.equal((await bot.session('9999999999999')).mode, 'HUMAN');
    assert.equal((await center.get(String(conv._id))).handoffReason, 'ต้องการขอใบเสร็จเดือนนี้');
    assert.equal((await center.list({ assigned: 'unassigned', actorId: 'staff' })).conversations.length, 1);
    await center.assign(String(conv._id), { id: 'staff', name: 'Agent' });
    await center.assign(String(conv._id), { id: 'staff', name: 'Agent' });
    assert.equal(await center.messages.countDocuments({ text: 'คุณAgent พร้อมให้บริการค่ะ' }), 1);
    const count = await center.messages.countDocuments({ 'sender.role': 'bot' });
    await send('ช่วยตอบอีกหน่อย', 'after-human'); await bot.tick();
    assert.equal(await center.messages.countDocuments({ 'sender.role': 'bot' }), count);
    await center.close(String(conv._id), 'staff');
    await bot.start('9999999999999', 'Test');
    assert.equal((await bot.session('9999999999999')).mode, 'AI');
    assert.equal(await center.conversations.countDocuments({}), 2);
    assert.equal(await db.collection('create_chatusers').countDocuments({}), 0);
    // A restart can pick up a committed inbound message without client resend.
    await send('คำถามใหม่', 'restart');
    const restarted = createArmaBot(center, { chat: async () => { throw Error('provider offline'); } });
    await restarted.tick();
    const last = await center.messages.find({ 'sender.role': 'bot' }).sort({ _id: -1 }).limit(1).next();
    assert.ok(last.text.includes('ยังตอบคำถามนี้ไม่ได้'));
    // An in-flight AI response must not appear after a human request.
    let release, entered;
    const ready = new Promise(resolve => { entered = resolve; });
    const slow = createArmaBot(center, { chat: () => {
      entered(); return new Promise(resolve => { release = resolve; });
    } });
    await send('คำถามระหว่างรอ', 'slow');
    const processing = slow.tick(); await ready;
    await send('ติดต่อเจ้าหน้าที่', 'interrupt');
    assert.equal((await bot.session('9999999999999')).mode, 'DETAILS');
    await send('ตรวจสอบยอดชำระ', 'interrupt-reason');
    assert.equal((await bot.session('9999999999999')).mode, 'HUMAN');
    release('คำตอบที่ต้องไม่แทรก'); await processing; await bot.tick();
    assert.equal(await center.messages.countDocuments({ text: 'คำตอบที่ต้องไม่แทรก' }), 0);
    // Recovering a stored reply never invokes the provider twice.
    await center.messages.updateOne({ _id: question.raw._id }, { $set: { aiStatus: 'PENDING' } });
    await bot.tick(); assert.equal(calls, 1);
  } finally { await db.dropDatabase(); await client.close(); }
});

test('reason entry survives attachments and a crash between persistence and queue transition', async () => {
  const client = await new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 4000 }).connect();
  const db = client.db(`ccare_bot_test_${crypto.randomBytes(6).toString('hex')}`);
  try {
    const center = createChatCenter(db); await center.initialize();
    const bot = createArmaBot(center, { chat: async () => { throw Error('Must not call AI during handoff'); } });
    const customer = '9999999999998';
    await bot.start(customer, 'Test');
    const send = (text, key, attachmentNames = []) => center.append({ channel: 'ARMA', externalUserId: customer,
      text, clientMessageId: key, attachmentNames, sender: { role: 'customer', id: customer, name: 'Test' } });
    const request = await send('ติดต่อเจ้าหน้าที่', 'request'); await bot.tick();
    await center.registerUploads([{ filename: 'slip.png', originalname: 'slip.png', mimetype: 'image/png', size: 10 }], customer);
    await send('', 'attachment', ['slip.png']); await bot.tick();
    assert.equal((await bot.session(customer)).mode, 'DETAILS');
    assert.equal((await center.list({ assigned: 'unassigned', actorId: 'staff' })).conversations.length, 0);
    const reason = await send('ชำระเงินแล้ว ต้องการให้ตรวจสอบ', 'reason');
    // Simulate a committed message whose conversation update was interrupted.
    await center.conversations.updateOne({ _id: request.raw.conversationId },
      { $set: { conversationMode: 'DETAILS' }, $unset: { handoffReason: '', handoffMessageId: '' } });
    await bot.tick();
    assert.equal((await bot.session(customer)).mode, 'HUMAN');
    assert.equal((await center.get(request.conversation.id)).handoffReason, reason.raw.text);
    assert.equal((await center.list({ assigned: 'unassigned', actorId: 'staff' })).conversations.length, 1);
    await send(reason.raw.text, 'reason'); await bot.tick();
    assert.equal(await center.messages.countDocuments({ clientRequestId: `reply:${reason.raw._id}` }), 1);
  } finally { await db.dropDatabase(); await client.close(); }
});
