const test = require("node:test");
const assert = require("node:assert/strict");
const {
  fetchGetpayByCitizenId,
  normalizeGetpayPayload,
} = require("../services/getpay.service");

test("normalizeGetpayPayload extracts Osballance and formats amount", () => {
  const result = normalizeGetpayPayload({
    customer: {
      Osballance: "25750.00",
      PaymentUrl: "https://pay.example/abc",
      ReceiptUrl: "https://receipt.example/abc",
    },
  });

  assert.equal(result.found, true);
  assert.equal(result.osBalance, "25750.00");
  assert.equal(result.formattedOsBalance, "25,750.00");
  assert.equal(result.paymentUrl, "https://pay.example/abc");
  assert.equal(result.receiptUrl, "https://receipt.example/abc");
});

test("normalizeGetpayPayload keeps multiple contract records", () => {
  const result = normalizeGetpayPayload([
    {
      CustomerID: "C001",
      TBuyFromName: "Loan A",
      Osballance: "1200.00",
    },
    {
      CustomerID: "C002",
      TBuyFromName: "Loan B",
      Osballance: "3400.00",
    },
  ]);

  assert.equal(result.found, true);
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].CustomerID, "C001");
  assert.equal(result.formattedOsBalance, "1,200.00");
});

test("fetchGetpayByCitizenId calls external API by citizen ID", async () => {
  const calls = [];
  const result = await fetchGetpayByCitizenId("123-4567890-123", {
    fetchImpl: async (url) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => [{ Osballance: 1200 }],
      };
    },
  });

  assert.equal(calls[0], "https://www.cfasia.co.th/api/getpay/1234567890123");
  assert.equal(result.found, true);
  assert.equal(result.formattedOsBalance, "1,200.00");
});
