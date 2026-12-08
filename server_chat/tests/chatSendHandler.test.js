const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createChatSendHandler } = require('../controller/chatSendHandler');

function setup(overrides = {}) {
  const events = [];
  const replies = [];
  const socket = { emit: (...args) => events.push(args) };
  const deps = {
    parsePayload: (data) => data, resolveIdCard: () => 'test-customer',
    unauthorized: () => {},
    save: async () => ({ _id: 'saved-message', image: ['image.png'] }),
    uploadUrl: (name) => `http://localhost/upload/${name}`,
    io: { emit: (...args) => events.push(args) }, countUnread: async () => [],
    ...overrides,
  };
  return { events, replies, run: (payload, ack = (reply) => replies.push(reply)) => createChatSendHandler(deps)(socket)(payload, ack) };
}

test('acknowledges only after persistence and preserves legacy broadcasts and calls without ack', async () => {
  let release;
  const state = setup({ save: () => new Promise((resolve) => { release = resolve; }) });
  const pending = state.run({ message: 'test' });
  assert.equal(state.replies.length, 0);
  release({ _id: 'saved-message', image: [] });
  await pending;
  assert.equal(state.replies[0].ok, true);
  assert.equal(state.replies[0].message._id, 'saved-message');
  assert.equal(state.events[0][0], 'receiveMessage');
  const legacy = setup();
  await legacy.run({ message: 'test' }, null);
  assert.equal(legacy.events[0][0], 'receiveMessage');
});

test('rejects invalid, unauthorized, and failed writes; notification failure does not reject a committed message', async () => {
  for (const payload of [null, []]) {
    const state = setup();
    await state.run(payload);
    assert.equal(state.replies[0].ok, false);
  }
  const denied = setup({ resolveIdCard: () => '' });
  await denied.run({});
  assert.equal(denied.replies[0].ok, false);
  const failed = setup({ save: async () => { throw new Error('DB unavailable'); } });
  await failed.run({});
  assert.equal(failed.replies[0].ok, false);
  assert.equal(failed.events.some(([name]) => name === 'receiveMessage'), false);
  const committed = setup({ countUnread: async () => { throw new Error('notification error'); } });
  await committed.run({});
  assert.equal(committed.replies.length, 1);
  assert.equal(committed.replies[0].ok, true);
});
