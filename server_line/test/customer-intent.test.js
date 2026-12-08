const test = require("node:test");
const assert = require("node:assert/strict");

const {
  INTENT,
  classifyIntent,
  requiresVerification,
} = require("../src/services/customer-intent.service");
const promotionService = require("../src/services/promotion.service");

test("treats greeting variations as greetings", () => {
  for (const message of [
    "สวัสดีครับ",
    "หวัดดีค่ะ",
    "Hello",
    "Hellow",
    "Helloo",
    "Helo",
    "Hi",
    "Hey!",
  ]) {
    assert.equal(classifyIntent(message), INTENT.GREETING, message);
  }
});

test("keeps ordinary conversation out of the verification flow", () => {
  for (const message of ["มีใครอยู่ไหม", "ช่วยอะไรได้บ้าง", "อยากคุย"]) {
    assert.equal(classifyIntent(message), INTENT.GENERAL, message);
    assert.equal(requiresVerification({ messageText: message }), false, message);
  }
});

test("requires verification only for protected customer requests", () => {
  for (const message of [
    "สวัสดีครับ ขอ QR ชำระเงิน",
    "สอบถามยอดค้าง",
    "ขอใบเสร็จ",
    "เลขสัญญาของฉัน",
  ]) {
    assert.equal(classifyIntent(message), INTENT.PROTECTED, message);
    assert.equal(requiresVerification({ messageText: message }), true, message);
  }
});

test("builds the zero-interest promotion and enrollment confirmation cards", () => {
  assert.equal(promotionService.isPromotionText("มีโปรโมชั่นไหม"), true);
  assert.equal(promotionService.isPromotionText("ขอ QR ชำระเงิน"), false);

  const promotion = promotionService.buildZeroInterestPromotionFlex();
  const confirmation = promotionService.buildZeroInterestEnrollmentConfirmationFlex();
  const joinButton = promotion.contents.footer.contents[0];

  assert.equal(promotion.type, "flex");
  assert.equal(joinButton.action.type, "postback");
  assert.match(joinButton.action.data, /action=join_zero_interest_promotion/);
  assert.equal(confirmation.type, "flex");
  assert.match(confirmation.altText, /รับเรื่องเข้าร่วมโครงการ/);
});
