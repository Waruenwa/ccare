const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const auth = require('../services/auth.service');
const center = require('../services/chat-center.service');
const router = require('../routes/chat.routes');
const errors = require('../middleware/error.middleware');
test('staff Chat API uses authenticated actor, rejects unauthorized roles and ignores forged sender payload', async () => {
  const original = { validate: auth.validateAccessToken, request: center.request, flag: process.env.CHAT_CENTER_ENABLED };
  process.env.CHAT_CENTER_ENABLED = 'true';
  auth.validateAccessToken = async role => ({ id: 'real-agent', role_ccare: role, displayName: 'Agent' });
  const calls = [];
  center.request = async (path, options) => {
    calls.push({ path, options });
    if (path === 'conversations/000000000000000000000001') return { conversation: { channel: 'ARMA', assignedUserId: 'real-agent' } };
    if (path === 'messages') return { message: { id: 'saved' } };
    return { conversations: [{ id: 'test', externalUserId: 'private-customer-key', channel: 'ARMA' }] };
  };
  const app = express(); app.use('/api/chat', router); app.use(errors);
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/chat`;
  const request = (path, role, body) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: {
    ...(role ? { Authorization: `Bearer ${role}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
  }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await request('/conversations')).status, 401);
    assert.equal((await request('/conversations','head')).status, 403);
    assert.equal((await request('/conversations','collector')).status, 403);
    assert.equal(calls.length, 0);
    const list = await (await request('/conversations?channel=ARMA','callcenter')).json();
    assert.equal(list.conversations[0].externalUserId, undefined);
    assert.equal(calls[0].options.actorId, 'real-agent');
    assert.equal((await request('/legacy/threads')).status, 401);
    assert.equal((await request('/legacy/threads', 'head')).status, 403);
    assert.equal((await request('/legacy/threads?page=2', 'callcenter')).status, 200);
    assert.ok(calls.some(call => call.path === 'legacy/threads?page=2' && call.options.actorId === 'real-agent'));
    assert.equal((await request('/legacy/threads/bad-id/messages', 'callcenter')).status, 400);
    assert.equal((await request('/conversations/000000000000000000000001/messages','callcenter', { text:'test',sender:{id:'forged'},actorId:'forged' })).status,201);
    const write = calls.find(call=>call.path==='messages');
    assert.equal(write.options.body.sender.id,'real-agent');
    assert.equal(write.options.actorId,'real-agent');
  } finally {
    auth.validateAccessToken=original.validate;center.request=original.request;
    if(original.flag===undefined)delete process.env.CHAT_CENTER_ENABLED;else process.env.CHAT_CENTER_ENABLED=original.flag;
    server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  }
});
