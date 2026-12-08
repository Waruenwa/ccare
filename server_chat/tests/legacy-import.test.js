const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MongoClient, ObjectId } = require('mongodb');
const crypto = require('crypto');
const { createChatCenter } = require('../services/chatCenter');

test('imported legacy strings and BSON values paginate, respect cutover and remain read only', async () => {
  const client = new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 4000 });
  const name = `ccare_legacy_test_${crypto.randomBytes(6).toString('hex')}`;
  const previous = process.env.CHAT_LEGACY_CUTOVER_AT;
  process.env.CHAT_LEGACY_CUTOVER_AT = '2026-11-30T00:00:00Z';
  await client.connect();
  const db = client.db(name), collection = db.collection('create_chatusers');
  try {
    const center = createChatCenter(db);
    await center.initialize();
    const customer = '9999999999999';
    const docs = Array.from({ length: 55 }, (_, i) => ({
      _id: i % 2 ? new ObjectId() : new ObjectId().toHexString(),
      id_card: customer, role: 'user', sender: 'Test customer', message: `message ${i}`, image: [],
      createdAt: i % 2 ? new Date('2026-03-05T05:40:13.964Z') : '2026-03-05T05:40:13.964Z',
    }));
    await collection.insertMany([...docs,
      { id_card: customer, createdAt: '2026-12-01T00:00:00Z', message: 'after cutover' },
      { id_card: customer, createdAt: 'invalid', message: 'invalid date' },
      { id_card: '8888888888888', createdAt: new Date('2020-01-01'), message: 'other customer' },
    ]);
    const snapshot = await collection.find({}).toArray();
    const first = await center.legacyHistory(customer);
    const second = await center.legacyHistory(customer, first.nextCursor);
    assert.equal(first.messages.length, 50);
    assert.equal(second.messages.length, 5);
    assert.equal(second.nextCursor, null);
    assert.equal(new Set([...first.messages, ...second.messages].map(x => x.id)).size, 55);
    assert.equal((await center.legacyHistory('7777777777777')).messages.length, 0);
    await assert.rejects(center.legacyHistory(customer, 'bad-cursor'), { status: 400 });
    const threads = await center.legacyThreads();
    assert.equal(threads.conversations.length, 2);
    assert.equal(JSON.stringify(threads).includes(customer), false);
    const thread = threads.conversations.find(x => x.displayName === 'Test customer');
    assert.equal((await center.legacyThreadHistory(thread.id)).messages.length, 50);
    await assert.rejects(center.legacyThreadHistory(new ObjectId().toHexString()), { status: 404 });
    const pages = await Promise.all([1, 2, 3].map(page => center.mobileHistory(customer, page, 20)));
    assert.equal(pages[0].totalMessages, 55);
    assert.equal(new Set(pages.flatMap(x => x.messages).map(x => x._id)).size, 55);
    assert.ok(pages[0].messages.every(x => x.createdAt instanceof Date));
    assert.equal(await center.conversations.countDocuments({}), 0);
    assert.equal(await center.messages.countDocuments({}), 0);
    assert.deepEqual(await collection.find({}).toArray(), snapshot);
  } finally {
    await db.dropDatabase(); await client.close();
    if (previous === undefined) delete process.env.CHAT_LEGACY_CUTOVER_AT;
    else process.env.CHAT_LEGACY_CUTOVER_AT = previous;
  }
});
