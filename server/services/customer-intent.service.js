const aiService = require("./ai.service");

function normalizeClassifierOutput(value) {
  return String(value || "").trim().toUpperCase();
}

async function requiresVerification({
  messageText,
  aiClient = aiService,
  timeoutMs = 15000,
}) {
  const text = String(messageText || "").trim();

  if (!text) {
    return false;
  }

  const output = await aiClient.chat({
    timeoutMs,
    messages: [
      {
        role: "system",
        content: [
          "You classify Thai LINE customer messages for a call center.",
          "Reply with exactly one label only: NEEDS_VERIFICATION or GENERAL.",
          "NEEDS_VERIFICATION means the customer asks for private account, contract, payment, balance, receipt, payment QR code, bill, payoff, due date, personal data, or any customer-specific financial information.",
          "GENERAL means greeting, asking if anyone is available, general support, hours, how to use the service, or asking what the bot can help with.",
          "Asking whether someone is available is always GENERAL, even if the customer says มีคนอยู่ไหม, อยู่ไหม, มีแอดมินไหม, or มีใครตอบไหม.",
          "Examples:",
          "สวัสดี มีใครอยู่ไหม => GENERAL",
          "ดี มีคนอยู่ไหม => GENERAL",
          "มีแอดมินไหม => GENERAL",
          "สอบถามยอดหน่อย => NEEDS_VERIFICATION",
          "ขอใบเสร็จชำระเงิน => NEEDS_VERIFICATION",
          "ขอคิวอาร์โค้ดจ่ายเงิน => NEEDS_VERIFICATION",
          "Do not answer the customer. Do not explain.",
        ].join("\n"),
      },
      {
        role: "user",
        content: text,
      },
    ],
  });

  return normalizeClassifierOutput(output).includes("NEEDS_VERIFICATION");
}

module.exports = {
  requiresVerification,
};
