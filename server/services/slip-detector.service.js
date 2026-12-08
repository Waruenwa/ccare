const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { randomUUID } = require("crypto");
const { promisify } = require("util");
const { Jimp } = require("jimp");
const jsQR = require("jsqr");

const execFileAsync = promisify(execFile);

const PAYMENT_SLIP_KEYWORDS = [
  "โอนเงิน",
  "โอนสำเร็จ",
  "รายการสำเร็จ",
  "ทำรายการสำเร็จ",
  "ชำระเงิน",
  "หลักฐานการโอน",
  "เลขที่รายการ",
  "เลขอ้างอิง",
  "พร้อมเพย์",
  "promptpay",
  "transaction",
  "reference",
  "ref",
  "amount",
  "transfer",
  "successful",
  "success",
  "paid",
  "payment",
  "receipt",
  "slip",
  "kbank",
  "scb",
  "krungthai",
  "bangkok bank",
  "ttb",
  "bay",
  "gsb",
];

const NON_SLIP_DOCUMENT_KEYWORDS = [
  "สัญญา",
  "ผู้เช่าซื้อ",
  "เงื่อนไข",
  "บัตรประชาชน",
  "สำเนา",
  "หนังสือ",
  "เอกสาร",
  "contract",
  "agreement",
  "citizen",
  "identification",
];

function normalizeOcrText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function getImageExtension(contentType) {
  if (/png/i.test(contentType || "")) {
    return ".png";
  }

  if (/webp/i.test(contentType || "")) {
    return ".webp";
  }

  return ".jpg";
}

function classifyQrData(qrData) {
  const normalizedQrData = String(qrData || "").trim();

  if (!normalizedQrData) {
    return null;
  }

  if (normalizedQrData.startsWith("00")) {
    return {
      type: "payment_slip",
      confidence: "high",
      slipScore: 8,
      text: "",
      detector: "qr",
      qrData: normalizedQrData,
    };
  }

  return null;
}

async function scanQrFromImageBuffer(imageBuffer) {
  const image = await Jimp.read(imageBuffer);
  const imageData = new Uint8ClampedArray(image.bitmap.data);
  const originalCode = jsQR(imageData, image.bitmap.width, image.bitmap.height);

  if (originalCode?.data) {
    return originalCode.data;
  }

  const resizedImage = image.clone().resize({
    w: image.bitmap.width * 2,
    h: image.bitmap.height * 2,
  });
  const resizedImageData = new Uint8ClampedArray(resizedImage.bitmap.data);
  const resizedCode = jsQR(
    resizedImageData,
    resizedImage.bitmap.width,
    resizedImage.bitmap.height
  );

  return resizedCode?.data || null;
}

async function readTextFromImage(imageBuffer, { contentType } = {}) {
  const tempPath = path.join(
    os.tmpdir(),
    `ccare-line-image-${Date.now()}-${randomUUID()}${getImageExtension(
      contentType
    )}`
  );

  await fs.writeFile(tempPath, imageBuffer);

  try {
    const { stdout } = await execFileAsync(
      "tesseract",
      [tempPath, "stdout", "-l", "tha+eng", "--psm", "6"],
      {
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 1024 * 1024,
      }
    );

    return stdout;
  } finally {
    await fs.unlink(tempPath).catch(() => {});
  }
}

function calculateSlipScore(normalizedText) {
  let score = 0;

  for (const keyword of PAYMENT_SLIP_KEYWORDS) {
    if (normalizedText.includes(keyword)) {
      score += 2;
    }
  }

  for (const keyword of NON_SLIP_DOCUMENT_KEYWORDS) {
    if (normalizedText.includes(keyword)) {
      score -= 2;
    }
  }

  if (/\b\d{1,3}(,\d{3})*(\.\d{2})?\b/.test(normalizedText)) {
    score += 1;
  }

  if (/\b(ref|reference|transaction|txn)[\s.:#-]*[a-z0-9-]{6,}/i.test(normalizedText)) {
    score += 2;
  }

  return score;
}

function classifyOcrText(ocrText) {
  const normalizedText = normalizeOcrText(ocrText);
  const slipScore = calculateSlipScore(normalizedText);

  return {
    type: slipScore >= 3 ? "payment_slip" : "unknown_image",
    confidence: slipScore >= 5 ? "high" : slipScore >= 3 ? "medium" : "low",
    slipScore,
    text: ocrText,
    detector: "ocr",
  };
}

async function classifyImageBuffer(imageBuffer, options = {}) {
  const qrScanner = options.scanQrFromImageBufferImpl || scanQrFromImageBuffer;
  const textReader = options.readTextFromImageImpl || readTextFromImage;
  const qrData = await qrScanner(imageBuffer).catch(() => null);
  const qrClassification = classifyQrData(qrData);

  if (qrClassification) {
    return qrClassification;
  }

  const text = await textReader(imageBuffer, options);
  return classifyOcrText(text);
}

module.exports = {
  classifyImageBuffer,
  classifyOcrText,
  classifyQrData,
  normalizeOcrText,
  scanQrFromImageBuffer,
};
