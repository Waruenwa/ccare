function failure(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

async function readHistory(path, params = {}, fetchImpl = fetch) {
  const base = process.env.ARMA_CHAT_API_BASE_URL;
  const token = process.env.INTERNAL_ARMA_API_TOKEN;
  if (!base || !token) throw failure(503, 'ยังไม่ได้ตั้งค่าการเชื่อมต่อประวัติ ARMA');
  const url = new URL(`${base.replace(/\/+$/, '')}/api/internal/arma/${path}`);
  Object.entries(params).forEach(([key, value]) => { if (value) url.searchParams.set(key, value); });
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { 'x-internal-arma-token': token },
      signal: AbortSignal.timeout(10000), redirect: 'error',
    });
  } catch (_) {
    throw failure(502, 'เชื่อมต่อ server_chat ไม่สำเร็จ กรุณาลองใหม่');
  }
  if (!response.ok) {
    const status = [400, 404].includes(response.status) ? response.status : 502;
    throw failure(status, status === 404 ? 'ไม่พบประวัติ ARMA' : 'โหลดประวัติ ARMA ไม่สำเร็จ');
  }
  const result = await response.json();
  if (result.messages) {
    const uploadBase = process.env.ARMA_UPLOAD_BASE_URL;
    result.messages = result.messages.map((message) => ({
      ...message,
      attachments: (message.attachments || []).map((attachment) => ({
        filename: attachment.filename,
        url: uploadBase && /^[^/\\]+\.(?:jpe?g|png|pdf)$/i.test(attachment.filename)
          ? `${uploadBase.replace(/\/+$/, '')}/${encodeURIComponent(attachment.filename)}` : null,
      })),
    }));
  }
  return result;
}

module.exports = { readHistory };
