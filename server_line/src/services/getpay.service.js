const GETPAY_BASE_URL = "https://www.cfasia.co.th/api/getpay";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function findFieldDeep(value, fieldNames) {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findFieldDeep(item, fieldNames);

      if (found !== undefined && found !== null && found !== "") {
        return found;
      }
    }

    return undefined;
  }

  const normalizedNames = fieldNames.map((fieldName) => fieldName.toLowerCase());

  for (const [key, fieldValue] of Object.entries(value)) {
    if (normalizedNames.includes(key.toLowerCase())) {
      return fieldValue;
    }
  }

  for (const fieldValue of Object.values(value)) {
    const found = findFieldDeep(fieldValue, fieldNames);

    if (found !== undefined && found !== null && found !== "") {
      return found;
    }
  }

  return undefined;
}

function normalizeAmount(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const normalized = Number(String(value).replace(/,/g, ""));

  if (!Number.isFinite(normalized)) {
    return String(value);
  }

  return normalized.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeGetpayRecords(payload) {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload.filter(Boolean);
  }

  if (Array.isArray(payload.data)) {
    return payload.data.filter(Boolean);
  }

  if (payload.data && typeof payload.data === "object") {
    return [payload.data];
  }

  if (typeof payload === "object") {
    return [payload];
  }

  return [];
}

function normalizeGetpayPayload(payload) {
  const records = normalizeGetpayRecords(payload);
  const record = records[0] || null;
  const osBalance = findFieldDeep(payload, [
    "Osballance",
    "Osbalance",
    "OSBALANCE",
    "osBalance",
    "outstandingBalance",
    "balance",
  ]);
  const paymentQr = findFieldDeep(payload, [
    "QrCode",
    "QRCode",
    "QRCODE",
    "qrCode",
    "qr",
    "QR",
    "paymentQr",
    "PaymentQR",
    "paymentQRCode",
    "PaymentQRCode",
  ]);
  const paymentUrl = findFieldDeep(payload, [
    "PaymentUrl",
    "paymentUrl",
    "PaymentURL",
    "payUrl",
    "PayUrl",
    "paymentLink",
    "PaymentLink",
    "linkPay",
    "LinkPay",
  ]);
  const receiptUrl = findFieldDeep(payload, [
    "ReceiptUrl",
    "receiptUrl",
    "ReceiptLink",
    "receiptLink",
    "Receipt",
    "receipt",
    "TaxInvoiceUrl",
    "taxInvoiceUrl",
    "InvoiceUrl",
    "invoiceUrl",
  ]);

  return {
    found: Boolean(record),
    records,
    raw: payload,
    osBalance,
    formattedOsBalance: normalizeAmount(osBalance),
    paymentQr,
    paymentUrl,
    receiptUrl,
  };
}

async function fetchGetpayByCitizenId(
  citizenId,
  { fetchImpl = fetch, timeoutMs = 15000 } = {}
) {
  const normalizedCitizenId = digitsOnly(citizenId);

  if (!/^\d{13}$/.test(normalizedCitizenId)) {
    throw createHttpError(400, "Citizen ID must be 13 digits");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(
      `${GETPAY_BASE_URL}/${encodeURIComponent(normalizedCitizenId)}`,
      {
        headers: {
          Accept: "application/json",
        },
        signal: controller.signal,
      }
    );

    if (response.status === 404) {
      return {
        found: false,
        raw: null,
        osBalance: null,
        formattedOsBalance: null,
      };
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const error = createHttpError(
        response.status,
        payload?.message || "Getpay API request failed"
      );
      error.getpayStatusCode = response.status;
      throw error;
    }

    if (!payload || (Array.isArray(payload) && payload.length === 0)) {
      return {
        found: false,
        raw: payload,
        osBalance: null,
        formattedOsBalance: null,
      };
    }

    return normalizeGetpayPayload(payload);
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = createHttpError(504, "Getpay API request timed out");
      timeoutError.cause = error;
      throw timeoutError;
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  fetchGetpayByCitizenId,
  normalizeGetpayPayload,
  normalizeGetpayRecords,
};
