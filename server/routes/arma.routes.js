const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireCallCenterAgent } = require('../middleware/callcenter-role.middleware');
const { readHistory } = require('../services/arma-history.service');

const router = express.Router();
function historyError(error, res, next) {
  if (error.statusCode === 502 || error.statusCode === 503) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  return next(error);
}
router.use(requireAuth, requireCallCenterAgent);
router.get('/threads', async (req, res, next) => {
  try { res.json(await readHistory('threads', { page: req.query.page })); }
  catch (error) { historyError(error, res, next); }
});
router.get('/threads/:id/messages', async (req, res, next) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'รหัสประวัติไม่ถูกต้อง' });
  try { res.json(await readHistory(`threads/${req.params.id}/messages`, { before: req.query.before })); }
  catch (error) { historyError(error, res, next); }
});
module.exports = router;
