// Normalize imported JSON values while reading; never rewrite the source collection.
const fail = message => Object.assign(new Error(message), { status: 400 });
function stages({ customerId, anchorId, before, cutover } = {}) {
  const pipeline = customerId ? [{ $match: { id_card: customerId } }] : [];
  pipeline.push({ $set: {
    _legacyAt: { $convert: { input: '$createdAt', to: 'date', onError: null, onNull: null } },
    _legacyId: { $toString: '$_id' }, _legacyKind: { $type: '$_id' },
  } });
  const filter = { _legacyAt: { $ne: null } };
  if (cutover) filter._legacyAt.$lte = new Date(cutover);
  if (anchorId) filter._legacyId = anchorId;
  if (before) {
    let cursor;
    try {
      cursor = JSON.parse(Buffer.from(String(before), 'base64url').toString());
      if (!Number.isFinite(Date.parse(cursor.at)) || !/^[a-f0-9]{24}$/i.test(cursor.id)
        || !['string', 'objectId'].includes(cursor.kind)) throw Error();
    } catch (_) { throw fail('Invalid legacy cursor'); }
    filter.$or = [
      { _legacyAt: { $lt: new Date(cursor.at) } },
      { _legacyAt: new Date(cursor.at), _legacyId: { $lt: cursor.id } },
      { _legacyAt: new Date(cursor.at), _legacyId: cursor.id, _legacyKind: { $lt: cursor.kind } },
    ];
  }
  pipeline.push({ $match: filter });
  return pipeline;
}
const sort = { _legacyAt: -1, _legacyId: -1, _legacyKind: -1 };
const cursor = row => Buffer.from(JSON.stringify({ at: row._legacyAt, id: row._legacyId, kind: row._legacyKind })).toString('base64url');
const clean = row => { const { _legacyAt, _legacyId, _legacyKind, ...doc } = row; return { ...doc, createdAt: _legacyAt }; };
module.exports = { stages, sort, cursor, clean };
