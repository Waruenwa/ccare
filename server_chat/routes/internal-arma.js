const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');
const Message = require('../model/model');

// This API is for the authenticated CCARE backend only, never a mobile client.
function requireInternalToken(req, res, next) {
  const expected = process.env.INTERNAL_ARMA_API_TOKEN || '';
  const received = req.get('x-internal-arma-token') || '';
  if (!expected) return res.status(503).json({ error: 'ARMA history API is not configured' });
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}

function createHistoryRouter(model = Message) {
  const router = express.Router();
  router.use(requireInternalToken);

  router.get('/threads', async (req, res) => {
    const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 10000);
    const limit = 30;
    try {
      const rows = await model.aggregate([
        { $match: { id_card: { $type: 'string', $regex: '^\\d{13}$' } } },
        { $sort: { createdAt: -1, _id: -1 } },
        { $group: {
          _id: '$id_card', anchorId: { $first: '$_id' },
          lastMessageAt: { $first: '$createdAt' }, body: { $first: '$message' },
          messageType: { $first: '$type' },
        } },
        { $sort: { lastMessageAt: -1, anchorId: -1 } },
        { $skip: (page - 1) * limit }, { $limit: limit + 1 },
        { $lookup: {
          from: model.collection.name, let: { customerId: '$_id' },
          pipeline: [
            { $match: { $expr: { $eq: ['$id_card', '$$customerId'] }, role: 'user' } },
            { $sort: { createdAt: -1, _id: -1 } }, { $limit: 1 }, { $project: { sender: 1 } },
          ], as: 'customer',
        } },
      ]);
      return res.json({
        threads: rows.slice(0, limit).map((row) => ({
          id: String(row.anchorId), channel: 'ARMA', source: 'legacy',
          displayName: row.customer?.[0]?.sender || 'ลูกค้า ARMA',
          lastMessageAt: row.lastMessageAt,
          preview: row.body || (row.messageType === 'file' ? 'ไฟล์แนบ' : row.messageType === 'image' ? 'รูปภาพ' : 'ข้อความ'),
        })),
        page, hasMore: rows.length > limit, readOnly: true,
      });
    } catch (_) {
      return res.status(502).json({ error: 'ไม่สามารถอ่านประวัติ ARMA ได้' });
    }
  });

  router.get('/threads/:id/messages', async (req, res) => {
    if (!/^[a-f0-9]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ error: 'รหัสประวัติไม่ถูกต้อง' });
    }
    let cursor;
    if (req.query.before) {
      try {
        cursor = JSON.parse(Buffer.from(String(req.query.before), 'base64url').toString());
        if (!/^[a-f0-9]{24}$/i.test(cursor.id) || !Number.isFinite(Date.parse(cursor.at))) throw new Error();
      } catch (_) {
        return res.status(400).json({ error: 'Cursor ไม่ถูกต้อง' });
      }
    }
    try {
      const anchor = await model.findById(req.params.id).lean();
      if (!anchor || !/^\d{13}$/.test(anchor.id_card)) return res.status(404).json({ error: 'ไม่พบประวัติ' });
      const filter = { id_card: anchor.id_card };
      if (cursor) filter.$or = [
        { createdAt: { $lt: new Date(cursor.at) } },
        { createdAt: new Date(cursor.at), _id: { $lt: new mongoose.Types.ObjectId(cursor.id) } },
      ];
      const rows = await model.find(filter).sort({ createdAt: -1, _id: -1 }).limit(51).lean();
      const visible = rows.slice(0, 50);
      const last = visible[visible.length - 1];
      return res.json({
        messages: visible.map((row) => ({
          id: `legacy:${row._id}`, source: 'legacy', body: row.message || '',
          direction: row.role === 'user' ? 'INBOUND' : 'OUTBOUND',
          senderName: row.role === 'user' ? row.sender : row.nameadmin || row.sender,
          messageType: row.type, createdAt: row.createdAt,
          // Return filenames only. The backend resolves them against a trusted origin.
          attachments: (row.image || []).filter((name) => typeof name === 'string').map((name) => ({ filename: name })),
        })).reverse(),
        nextCursor: rows.length > 50 && last ? Buffer.from(JSON.stringify({ at: last.createdAt, id: String(last._id) })).toString('base64url') : null,
        readOnly: true,
      });
    } catch (_) {
      return res.status(502).json({ error: 'ไม่สามารถอ่านข้อความ ARMA ได้' });
    }
  });
  return router;
}

module.exports = express.Router().use('/api/internal/arma', createHistoryRouter());
module.exports.createHistoryRouter = createHistoryRouter;
