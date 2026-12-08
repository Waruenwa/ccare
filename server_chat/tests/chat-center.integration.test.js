const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const { getCenter } = require('../services/chatCenter');

test('Center integrates ARMA/LINE, atomic claims, idempotency, history, files and scoped service APIs on isolated local MongoDB', async () => {
  const name = `ccare_center_test_${crypto.randomBytes(6).toString('hex')}`;
  const previous = { ...process.env };
  Object.assign(process.env, { CHAT_CENTER_ENABLED: 'true', CHAT_CENTER_INTERNAL_TOKEN: 'core-test', CHAT_CENTER_LINE_TOKEN: 'line-test', CHAT_SECRET_KEY: 'center-test-secret' });
  await mongoose.connect(`mongodb://127.0.0.1:27017/${name}`, { serverSelectionTimeoutMS: 4000 });
  const center = getCenter();
  const uploadedFiles = [];
  const app = express(); app.use(express.json()); app.use(require('../routes/chat-center')); app.use(require('../routes/mobile-center'));
  const server = http.createServer(app);
  const io = new Server(server);
  io.use(require('../middleware/auth').attachSocketUser);
  require('../store/chatIo').setIo(io);
  require('../controller/centerSocket').registerCenterSocket(io);
  server.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/internal/chat/`;
  async function request(path, body, token = 'core-test', actor = 'agent-1') {
    const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: {
      'x-chat-center-token': token, 'x-chat-actor-id': actor, ...(body ? { 'Content-Type': 'application/json' } : {}),
    }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json() };
  }
  try {
    await center.initialize();
    const payload = { channel: 'ARMA', externalUserId: 'test-customer', text: 'hello', clientMessageId: 'same-key', sender: { role: 'customer', id: 'test-customer', name: 'Test' } };
    const results = await Promise.all(Array.from({ length: 10 }, () => center.append(payload)));
    assert.equal(new Set(results.map(x => x.message.id)).size, 1);
    assert.equal(await center.messages.countDocuments({}), 1);
    const id = results[0].conversation.id;
    const line = await center.append({ ...payload, channel: 'LINE' });
    assert.notEqual(line.conversation.id, id);
    await assert.rejects(center.append({ ...payload, text: 'different' }), { status: 409 });
    await assert.rejects(center.assign(id, { id: 'agent-1' }), { status: 409 });
    // Staff can claim only after the customer has requested human support.
    await center.conversations.updateOne({ _id: results[0].raw.conversationId }, { $set: { conversationMode: 'HUMAN' } });
    const claims = await Promise.allSettled([center.assign(id, { id: 'agent-1' }), center.assign(id, { id: 'agent-2' })]);
    assert.equal(claims.filter(r => r.status === 'fulfilled').length, 1);
    const owner = (await center.get(id)).assignedAgentId;
    const form = new FormData();
    form.append('image', new Blob(['%PDF-1.4\nTest document\n%%EOF'], { type: 'application/pdf' }), 'test-document.pdf');
    const uploadResponse = await fetch(`${base}conversations/${id}/uploads`, { method: 'POST',
      headers: { 'x-chat-center-token': 'core-test', 'x-chat-actor-id': owner }, body: form });
    assert.equal(uploadResponse.status, 200);
    const uploaded = await uploadResponse.json();
    uploadedFiles.push(uploaded.attachments[0].storageKey);
    assert.equal(uploaded.attachments[0].originalFilename, 'test-document.pdf');
    assert.equal((await request(`conversations/${id}/messages`, null, 'core-test', 'other-agent')).status, 403);
    assert.equal((await request('conversations', null, 'wrong')).status, 401);
    assert.equal((await request(`conversations/${id}/assign`, {}, 'line-test')).status, 403);
    assert.equal((await request('messages', { ...payload, channel: 'ARMA' }, 'line-test')).status, 403);
    await center.registerUploads([{ filename: 'fixture.pdf', originalname: 'document.pdf', mimetype: 'application/pdf', size: 10 }], owner, id);
    await assert.rejects(center.append({ conversationId: id, sender: { role: 'agent', id: 'other-agent' }, attachmentNames: ['fixture.pdf'] }), { status: 403 });
    const file = await center.append({ conversationId: id, sender: { role: 'agent', id: owner }, attachmentNames: ['fixture.pdf'], clientMessageId: 'file-key' });
    assert.equal(file.message.attachments[0].filename, 'document.pdf');
    await center.markRead(id, 'customer:test-customer');
    assert.equal(await center.unread(id, 'customer:test-customer', 'agent'), 0);
    const first = await center.history(id, null, 1);
    const next = await center.history(id, first.nextCursor, 1);
    assert.equal(first.messages.length, 1);
    assert.equal(next.messages.length, 1);
    assert.notEqual(first.messages[0].id, next.messages[0].id);
    const legacyDoc = { id_card: 'test-customer', sender: 'old', role: 'user', message: 'old message', image: [], createdAt: new Date('2020-01-01') };
    await mongoose.connection.db.collection('create_chatusers').insertOne(legacyDoc);
    const legacy = await center.legacyHistory('test-customer');
    assert.equal(legacy.messages.length, 1);
    assert.equal(legacy.messages[0].source, 'legacy');
    assert.equal((await center.legacyHistory('somebody-else')).messages.length, 0);
    assert.equal((await request('legacy/threads', null, 'line-test')).status, 403);
    assert.equal((await request('legacy/threads', null, 'core-test', '')).status, 403);
    // The legacy browser accepts only actual mobile identities (13 digits).
    assert.equal((await request(`legacy/threads/${legacyDoc._id}/messages`)).status, 404);
    const browserFixture = await mongoose.connection.db.collection('create_chatusers').insertOne({ ...legacyDoc, _id: new mongoose.Types.ObjectId(), id_card: '9999999999999' });
    assert.equal((await request(`legacy/threads/${browserFixture.insertedId}/messages`)).data.messages.length, 1);
    await mongoose.connection.db.collection('create_chatusers').deleteOne({ _id: browserFixture.insertedId });
    const mobile = await center.mobileHistory('test-customer', 1, 20);
    assert.equal(mobile.totalMessages, 4); // Two ARMA messages, staff-ready notice, one legacy; LINE is excluded.
    assert.equal(mobile.messages.filter(row => row.conversationId === id).length, 3);
    await center.close(id, owner);
    const countBeforeRetry = await center.conversations.countDocuments({ channel: 'ARMA' });
    assert.equal((await center.append(payload)).message.id, results[0].message.id);
    assert.equal(await center.conversations.countDocuments({ channel: 'ARMA' }), countBeforeRetry);
    const reopened = await center.append({ ...payload, clientMessageId: 'next-case' });
    assert.notEqual(reopened.conversation.id, id);
    assert.equal(await mongoose.connection.db.collection('create_chatusers').countDocuments({}), 1);
    // LINE queued delivery is leased, then completed only by the LINE worker.
    await center.append({ channel: 'LINE', externalUserId: 'line-delivery', text: 'reply', sender: { role: 'bot', id: 'line-bot' }, deliveryStatus: 'PENDING' });
    const job = await request('deliveries/claim', {}, 'line-test');
    assert.ok(job.data.delivery.retryKey);
    assert.equal((await request(`deliveries/${job.data.delivery.id}/result`, { lease: 'wrong', ok: true }, 'line-test')).status, 409);
    assert.equal((await request(`deliveries/${job.data.delivery.id}/result`, { lease: job.data.delivery.lease, ok: true }, 'line-test')).status, 200);
    const event = { webhookEventId: 'event-test', type: 'message', source: { userId: 'line-test' }, message: { id: 'provider-id', type: 'text', text: 'test' } };
    await request('line-events', { event }, 'line-test'); await request('line-events', { event }, 'line-test');
    assert.equal(await center.inbox.countDocuments({}), 1);
    assert.ok((await request('line-events/claim', {}, 'line-test')).data.item);
    // Exercise the actual Socket.IO framing + mobile token adapter, not only the service.
    const sockets = [];
    const connectMobile = (card) => new Promise((resolve, reject) => {
      const token = CryptoJS.AES.encrypt(jwt.sign({ user: { id_card: card } }, 'center-test-secret'), 'center-test-secret').toString();
      const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/socket.io/?EIO=4&transport=websocket`);
      sockets.push(ws);
      const timer = setTimeout(() => reject(new Error('Socket login timeout')), 4000);
      const received = [];
      ws.onmessage = ({ data }) => {
        const packet = String(data);
        if (packet.startsWith('0')) ws.send(`40${JSON.stringify({ token })}`);
        else if (packet.startsWith('40')) { clearTimeout(timer); resolve({ ws, received, token }); }
        else if (packet.startsWith('42')) received.push(JSON.parse(packet.slice(2)));
        else if (packet === '2') ws.send('3');
      };
      ws.onerror = () => reject(new Error('Socket connection failed'));
    });
    const mobile1 = await connectMobile('9999999999991');
    const mobile2 = await connectMobile('9999999999992');
    const send = (mobile, payload) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Ack timeout')), 4000);
      const listener = ({ data }) => {
        if (String(data).startsWith('431')) { clearTimeout(timer); mobile.ws.removeEventListener('message', listener); resolve(JSON.parse(String(data).slice(3))[0]); }
      };
      mobile.ws.addEventListener('message', listener);
      mobile.ws.send(`421${JSON.stringify(['sendMessage', JSON.stringify(payload)])}`);
    });
    const outgoing = { role: 'user', id_card: '9999999999991', sender: 'Socket Test', message: 'socket message', clientMessageId: 'socket-request' };
    const saved = await send(mobile1, outgoing);
    assert.equal(saved.ok, true);
    assert.equal((await send(mobile1, outgoing)).message._id, saved.message._id);
    assert.equal((await send(mobile2, outgoing)).ok, false);
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(mobile2.received.some(([name]) => name === 'receiveMessage'), false);
    const mobileResponse = await fetch(`http://127.0.0.1:${server.address().port}/getPageMessages?page=1&limit=20`, { headers: { tokenmobile: mobile1.token } });
    const mobilePage = await mobileResponse.json();
    assert.equal(mobilePage.messages.length, 1);
    assert.ok(mobilePage.historyAnchor);
    const mobileBase = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(`${mobileBase}/chat/session`)).status, 401);
    const state = await fetch(`${mobileBase}/chat/session`, { headers: { tokenmobile: mobile1.token } }).then(r => r.json());
    assert.equal(state.mode, 'AI');
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = await fetch(`${mobileBase}/chat/start`, { method: 'POST', headers: { tokenmobile: mobile1.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ sender: 'Socket Test' }) });
      assert.equal(started.status, 200);
    }
    assert.equal(await center.messages.countDocuments({ customerId: '9999999999991', 'sender.role': 'bot' }), 0);
    assert.equal((await fetch(`${mobileBase}/chat/session?id_card=9999999999992`, { headers: { tokenmobile: mobile1.token } })).status, 403);
    for (const ws of sockets) ws.close();
  } finally {
    await new Promise(resolve => io.close(resolve));
    require('../store/chatIo').setIo(null);
    if (!/^ccare_center_test_[a-f0-9]+$/.test(mongoose.connection.db.databaseName)) throw new Error('Refusing non-test database cleanup');
    await mongoose.connection.db.dropDatabase(); await mongoose.disconnect();
    const path = require('path'), fs = require('fs/promises');
    const directory = path.resolve(__dirname, '..', 'upload', 'img');
    for (const filename of uploadedFiles) {
      const target = path.resolve(directory, filename);
      if (path.dirname(target) !== directory) throw new Error('Invalid test file cleanup path');
      await fs.unlink(target);
    }
    for (const key of ['CHAT_CENTER_ENABLED','CHAT_CENTER_INTERNAL_TOKEN','CHAT_CENTER_LINE_TOKEN','CHAT_SECRET_KEY']) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
  }
});
