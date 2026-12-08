const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readHistory } = require('../services/arma-history.service');

test('ARMA history fails closed until configured, normalizes files, and masks upstream auth errors', async () => {
  const previous = { ...process.env };
  try {
    delete process.env.ARMA_CHAT_API_BASE_URL;
    delete process.env.INTERNAL_ARMA_API_TOKEN;
    await assert.rejects(readHistory('threads'), { statusCode: 503 });
    process.env.ARMA_CHAT_API_BASE_URL = 'http://127.0.0.1:5700';
    process.env.INTERNAL_ARMA_API_TOKEN = 'test-internal-token';
    process.env.ARMA_UPLOAD_BASE_URL = 'http://localhost:5700/upload/img/';
    const result = await readHistory('threads/abc/messages', { before: 'a+b' }, async (url, options) => {
      assert.equal(url.searchParams.get('before'), 'a+b');
      assert.equal(options.headers['x-internal-arma-token'], 'test-internal-token');
      assert.equal(options.redirect, 'error');
      return { ok: true, json: async () => ({ messages: [{ attachments: [
        { filename: 'picture.png' }, { filename: '../private.pdf' }, { filename: 'script.html' },
      ] }] }) };
    });
    assert.equal(result.messages[0].attachments[0].url, 'http://localhost:5700/upload/img/picture.png');
    assert.equal(result.messages[0].attachments[1].url, null);
    assert.equal(result.messages[0].attachments[2].url, null);
    await assert.rejects(readHistory('threads', {}, async () => ({ ok: false, status: 401 })), { statusCode: 502 });
    await assert.rejects(readHistory('threads', {}, async () => { throw new Error('secret details'); }), { statusCode: 502 });
  } finally {
    for (const key of ['ARMA_CHAT_API_BASE_URL', 'INTERNAL_ARMA_API_TOKEN', 'ARMA_UPLOAD_BASE_URL']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
