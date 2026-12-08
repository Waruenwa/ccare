const enabled = () => process.env.CHAT_CENTER_ENABLED === 'true';
async function request(path, { method = 'GET', body, actorId, contentType, stream } = {}) {
  const base = process.env.CHAT_CENTER_URL || process.env.ARMA_CHAT_API_BASE_URL;
  const token = process.env.CHAT_CENTER_INTERNAL_TOKEN;
  if (!base || !token) throw Object.assign(new Error('Chat Center is not configured'), { statusCode: 503 });
  let response;
  try {
    response = await fetch(`${base.replace(/\/+$/, '')}/api/internal/chat/${path}`, {
      method, headers: { 'x-chat-center-token': token,
        ...(actorId ? { 'x-chat-actor-id': actorId } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : contentType ? { 'Content-Type': contentType } : {}) },
      body: stream || (body ? JSON.stringify(body) : undefined), ...(stream ? { duplex: 'half' } : {}),
      signal: AbortSignal.timeout(stream ? 120000 : 15000), redirect: 'error',
    });
  } catch (_) { throw Object.assign(new Error('Chat Center is unavailable'), { statusCode: 502 }); }
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Chat Center request failed'), { statusCode: response.status });
  return result;
}
async function syncLineCase(conversation) {
  if (!enabled() || !conversation) return;
  const lineUserId = conversation.lineContact?.lineUserId || conversation.lineUserId;
  if (!lineUserId) return;
  return request('line-case', { method: 'POST', body: {
    lineUserId, caseId: String(conversation.id || conversation.conversationId),
    displayName: conversation.lineContact?.displayName || conversation.displayName,
    conversationMode: conversation.conversationMode, status: conversation.status,
    assignedUserId: conversation.assignedUserId, assignedUserName: conversation.assignedUserName,
  } });
}
async function decorate(rows) {
  if (!enabled()) return rows;
  return Promise.all(rows.map(async row => {
    if (!row.lineUserId) return row;
    const result = await request(`line/${encodeURIComponent(row.lineUserId)}/messages?limit=1&order=desc`);
    const last = result.messages[0];
    return last ? { ...row, lastMessagePreview: last.body || 'ไฟล์แนบ', lastMessageDirection: last.direction, lastMessageCreatedAt: last.createdAt } : row;
  }));
}
module.exports = { enabled, request, syncLineCase, decorate };
