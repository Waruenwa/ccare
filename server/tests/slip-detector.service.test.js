const test = require("node:test");
const assert = require("node:assert/strict");
const {
  classifyImageBuffer,
  classifyOcrText,
  classifyQrData,
} = require("../services/slip-detector.service");

test("classifyQrData detects PromptPay QR as payment slip", () => {
  const result = classifyQrData("00020101021229370016A000000677010111");

  assert.equal(result.type, "payment_slip");
  assert.equal(result.confidence, "high");
  assert.equal(result.detector, "qr");
});

test("classifyQrData ignores non-PromptPay QR data", () => {
  const result = classifyQrData("|013555500726300\nCUS-001\n1234567890123\n00000");

  assert.equal(result, null);
});

test("classifyImageBuffer returns QR result before running OCR", async () => {
  let ocrCalled = false;

  const result = await classifyImageBuffer(Buffer.from("fake-image"), {
    scanQrFromImageBufferImpl: async () => "00020101021229370016A000000677010111",
    readTextFromImageImpl: async () => {
      ocrCalled = true;
      return "";
    },
  });

  assert.equal(result.type, "payment_slip");
  assert.equal(result.detector, "qr");
  assert.equal(ocrCalled, false);
});

test("classifyImageBuffer falls back to OCR when QR is not a slip", async () => {
  const result = await classifyImageBuffer(Buffer.from("fake-image"), {
    scanQrFromImageBufferImpl: async () => null,
    readTextFromImageImpl: async () => `
      โอนเงินสำเร็จ
      จำนวนเงิน 2,500.00 บาท
      เลขอ้างอิง TRX250415001
    `,
  });

  assert.equal(result.type, "payment_slip");
  assert.equal(result.detector, "ocr");
});

test("classifyOcrText detects payment slip keywords", () => {
  const result = classifyOcrText(`
    โอนเงินสำเร็จ
    จำนวนเงิน 2,500.00 บาท
    เลขอ้างอิง TRX250415001
    PromptPay
  `);

  assert.equal(result.type, "payment_slip");
  assert.equal(result.confidence, "high");
});

test("classifyOcrText treats contract document as unknown image", () => {
  const result = classifyOcrText(`
    หนังสือสัญญาเช่าซื้อ
    ผู้เช่าซื้อ นายสมชาย ใจดี
    เงื่อนไขการชำระเงิน
  `);

  assert.equal(result.type, "unknown_image");
});
