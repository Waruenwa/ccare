async function proxyLineWebhook(req, res, next) {
  if (process.env.CHAT_CENTER_ENABLED !== 'true') return next();
  try {
    const base = (process.env.LINE_ADAPTER_URL || 'http://127.0.0.1:4001').replace(/\/+$/, '');
    const response = await fetch(`${base}/api/line/webhook`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-line-signature': req.get('x-line-signature') || '' },
      body: req.body, signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    return res.status(response.status).json(await response.json());
  } catch (_) { return res.status(502).json({ error: 'LINE adapter is unavailable' }); }
}
module.exports = { proxyLineWebhook };
