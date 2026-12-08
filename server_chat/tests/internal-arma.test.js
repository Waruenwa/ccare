const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createHistoryRouter } = require('../routes/internal-arma');

test('internal ARMA history authorizes requests, scopes messages, paginates, and never exposes id_card', async () => {
  const oldToken = process.env.INTERNAL_ARMA_API_TOKEN;
  const customerId = '9999999999999';
  const anchorId = '000000000000000000000001';
  let databaseCalls = 0;
  let capturedFilter;
  const rows = Array.from({ length: 51 }, (_, index) => ({
    _id: (100 - index).toString(16).padStart(24, '0'),
    id_card: customerId, role: 'user', sender: 'Test customer', type: 'file',
    message: '', image: ['document.pdf'], createdAt: new Date('2026-11-30T01:00:00Z'),
  }));
  const model = {
    collection: { name: 'create_chatusers' },
    aggregate: async () => { databaseCalls++; return [{
      _id: customerId, anchorId, customer: [{ sender: 'Test customer' }],
      messageType: 'file', lastMessageAt: rows[0].createdAt,
    }]; },
    findById: () => ({ lean: async () => { databaseCalls++; return { id_card: customerId }; } }),
    find: (filter) => {
      capturedFilter = filter;
      return { sort: () => ({ limit: () => ({ lean: async () => { databaseCalls++; return rows; } }) }) };
    },
  };
  const app = express();
  app.use('/api/internal/arma', createHistoryRouter(model));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/internal/arma`;
  const request = (path, token) => fetch(base + path, { headers: token ? { 'x-internal-arma-token': token } : {} });
  try {
    delete process.env.INTERNAL_ARMA_API_TOKEN;
    assert.equal((await request('/threads')).status, 503);
    process.env.INTERNAL_ARMA_API_TOKEN = 'test-token';
    assert.equal((await request('/threads')).status, 401);
    assert.equal((await request('/threads', 'wrong')).status, 401);
    assert.equal(databaseCalls, 0);
    const list = await (await request('/threads', 'test-token')).json();
    assert.equal(list.threads[0].displayName, 'Test customer');
    assert.equal(JSON.stringify(list).includes(customerId), false);
    assert.equal((await request('/threads/not-an-id/messages', 'test-token')).status, 400);
    assert.equal((await request(`/threads/${anchorId}/messages?before=bad`, 'test-token')).status, 400);
    const messages = await (await request(`/threads/${anchorId}/messages`, 'test-token')).json();
    assert.equal(messages.messages.length, 50);
    assert.equal(messages.messages[0].attachments[0].filename, 'document.pdf');
    assert.equal(capturedFilter.id_card, customerId);
    assert.equal(JSON.stringify(messages).includes(customerId), false);
    assert.ok(messages.nextCursor);
    await request(`/threads/${anchorId}/messages?before=${messages.nextCursor}`, 'test-token');
    assert.equal(capturedFilter.$or.length, 2);
    assert.equal((await request(`/threads/${anchorId}/messages?before=${Buffer.from('{"id":"bad","at":"bad"}').toString('base64url')}`, 'test-token')).status, 400);
  } finally {
    if (oldToken === undefined) delete process.env.INTERNAL_ARMA_API_TOKEN;
    else process.env.INTERNAL_ARMA_API_TOKEN = oldToken;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
