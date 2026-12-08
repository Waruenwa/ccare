const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const authService = require('../services/auth.service');
const armaRoutes = require('../routes/arma.routes');
const errorHandler = require('../middleware/error.middleware');

test('ARMA staff API rejects anonymous, head, and collector callers before upstream access', async () => {
  const originalValidate = authService.validateAccessToken;
  const oldBase = process.env.ARMA_CHAT_API_BASE_URL;
  authService.validateAccessToken = async (token) => ({ id: 'staff-test', role_ccare: token });
  delete process.env.ARMA_CHAT_API_BASE_URL;
  const app = express();
  app.use('/api/arma', armaRoutes);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/arma/threads`;
  const request = (role) => fetch(url, { headers: role ? { Authorization: `Bearer ${role}` } : {} });
  try {
    assert.equal((await request()).status, 401);
    assert.equal((await request('head')).status, 403);
    assert.equal((await request('collector')).status, 403);
    const result = await request('callcenter');
    assert.equal(result.status, 503);
    assert.match((await result.json()).error, /ARMA/);
  } finally {
    authService.validateAccessToken = originalValidate;
    if (oldBase === undefined) delete process.env.ARMA_CHAT_API_BASE_URL;
    else process.env.ARMA_CHAT_API_BASE_URL = oldBase;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
