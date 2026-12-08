const test = require("node:test");
const assert = require("node:assert/strict");
const { requiresVerification } = require("../services/customer-intent.service");

test("requiresVerification returns true for private account intent label", async () => {
  const result = await requiresVerification({
    messageText: "อยากได้คิวอาร์โค้ดไว้จ่ายเงิน",
    aiClient: {
      chat: async () => "NEEDS_VERIFICATION",
    },
  });

  assert.equal(result, true);
});

test("requiresVerification returns false for general support label", async () => {
  const result = await requiresVerification({
    messageText: "ดี มีคนอยู่ไหม",
    aiClient: {
      chat: async () => "GENERAL",
    },
  });

  assert.equal(result, false);
});
