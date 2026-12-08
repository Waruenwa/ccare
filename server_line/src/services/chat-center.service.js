const crypto = require('crypto');
const enabled = () => process.env.CHAT_CENTER_ENABLED === 'true';
const contexts = new Map();
async function request(path, body) {
  const base = process.env.CHAT_CENTER_URL;
  const token = process.env.CHAT_CENTER_LINE_TOKEN;
  if (!base || !token) throw new Error('LINE Chat Center is not configured');
  const response = await fetch(`${base.replace(/\/+$/, '')}/api/internal/chat/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-chat-center-token': token },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000), redirect: 'error',
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Chat Center request failed'), { statusCode: response.status });
  return result;
}
async function incoming(event) {
  if (!enabled() || !event.source?.userId) return;
  const now = Date.now();
  for (const [key, value] of contexts) if (value.expires < now) contexts.delete(key);
  if (event.replyToken) contexts.set(event.replyToken, { lineUserId: event.source.userId, eventId: event.webhookEventId || event.message?.id, expires: now + 600000 });
  if (event.type !== 'message') return;
  const message = event.message;
  const eventId = event.webhookEventId || message.id;
  const exists = await request('line-message-lookup', { eventId, lineUserId: event.source.userId });
  if (exists.exists) return;
  const attachmentNames = [];
  const filename = message.type === 'image' ? 'line-image.jpg' : message.fileName;
  if (['image', 'file'].includes(message.type) && /\.(?:jpe?g|png|pdf)$/i.test(filename || '')) {
    const response = await fetch(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(message.id)}/content`, {
      headers: { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Cannot download LINE attachment');
    if (Number(response.headers.get('content-length')) > 30 * 1024 * 1024) throw new Error('LINE file exceeds 30 MB');
    const chunks = []; let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 30 * 1024 * 1024) { await response.body.cancel().catch(() => {}); throw new Error('LINE file exceeds 30 MB'); }
      chunks.push(chunk);
    }
    const mime = response.headers.get('content-type') || 'application/octet-stream';
    const actualName = message.type === 'image' && mime.includes('png') ? 'line-image.png' : filename;
    const form = new FormData(); form.append('image', new Blob(chunks, { type: mime }), actualName);
    const uploaded = await fetch(`${process.env.CHAT_CENTER_URL.replace(/\/+$/, '')}/api/internal/chat/provider-upload/${encodeURIComponent(event.source.userId)}`, {
      method: 'POST', headers: { 'x-chat-center-token': process.env.CHAT_CENTER_LINE_TOKEN }, body: form, signal: AbortSignal.timeout(60000),
    });
    if (!uploaded.ok) throw new Error('Cannot store LINE attachment');
    const result = await uploaded.json();
    attachmentNames.push(...result.attachments.map(file => file.storageKey));
  }
  await request('messages', { channel: 'LINE', externalUserId: event.source.userId,
    text: message.text || (attachmentNames.length ? '' : `[${message.type}${message.fileName ? `: ${message.fileName}` : ''}]`),
    attachmentNames, clientMessageId: eventId, sourceEventId: eventId,
    sender: { role: 'customer', id: event.source.userId, name: 'LINE User' } });
}
async function outgoing({ replyToken, lineUserId, messages, direct = false }) {
  if (!enabled()) return null;
  const context = replyToken ? contexts.get(replyToken) : null;
  const target = lineUserId || context?.lineUserId;
  if (!target) throw new Error('No LINE identity available for archived reply');
  const text = messages.map(item => item.text || item.altText || `[${item.type}]`).join('\n');
  const result = await request('messages', { channel: 'LINE', externalUserId: target,
    text, providerMessages: messages, deliveryStatus: direct ? 'DIRECT' : 'PENDING',
    clientMessageId: direct && context?.eventId ? `reply:${context.eventId}:${crypto.createHash('sha256').update(JSON.stringify(messages)).digest('hex')}` : crypto.randomUUID(),
    sender: { role: 'bot', id: 'line-bot', name: 'CCare' } });
  return result.message;
}
function startWorker(processEvents) {
  if (!enabled()) return () => {};
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const { item } = await request('line-events/claim', {});
      if (item) {
        try { await processEvents([item.event], { throwOnError: true });
          await request('line-events/result', { ...item, event: undefined, ok: true });
        } catch (error) { await request('line-events/result', { eventKey: item.eventKey, lease: item.lease, ok: false, error: error.message }); }
      }
      const { delivery } = await request('deliveries/claim', {});
      if (delivery) {
        try {
          const payload = delivery.providerMessages || [
            ...(delivery.body ? [{ type: 'text', text: delivery.body }] : []),
            ...delivery.attachments.map(file => ({ type: 'text', text: `${file.filename}\n${file.url}` })),
          ];
          let accepted = true, status = 200;
          for (let offset = 0; offset < payload.length; offset += 5) {
            const digest = crypto.createHash('sha256').update(`${delivery.retryKey}:${offset}`).digest('hex');
            const retryKey = offset === 0 ? delivery.retryKey : `${digest.slice(0,8)}-${digest.slice(8,12)}-4${digest.slice(13,16)}-8${digest.slice(17,20)}-${digest.slice(20,32)}`;
            const response = await fetch('https://api.line.me/v2/bot/message/push', {
              method: 'POST', headers: { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
                'Content-Type': 'application/json', 'X-Line-Retry-Key': retryKey },
              body: JSON.stringify({ to: delivery.target, messages: payload.slice(offset, offset + 5) }), signal: AbortSignal.timeout(20000),
            });
            status = response.status;
            accepted = response.ok || (status === 409 && response.headers.has('x-line-accepted-request-id'));
            if (!accepted) break;
          }
          await request(`deliveries/${delivery.id}/result`, { lease: delivery.lease, ok: accepted,
            retryable: status === 429 || status >= 500, error: accepted ? null : `LINE HTTP ${status}` });
        } catch (error) { await request(`deliveries/${delivery.id}/result`, { lease: delivery.lease, ok: false, retryable: true, error: error.message }); }
      }
    } catch (error) { console.warn('LINE Chat Center worker unavailable', error.name); }
    finally { busy = false; }
  }, 1000);
  timer.unref();
  return () => clearInterval(timer);
}
module.exports = { enabled, request, incoming, outgoing, startWorker };
