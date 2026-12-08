const readline = require("node:readline/promises");
const env = require("../config/env");
const aiService = require("../services/ai.service");
const { requiresVerification } = require("../services/customer-intent.service");
const { buildSystemPrompt } = require("../services/ai-conversation.service");

async function main() {
  console.log(`AI provider: ${env.aiProvider}`);
  if (env.aiProvider === "gemini") console.log(`Model: ${env.geminiModel}`);
  const messages = [{ role: "system", content: buildSystemPrompt({ lineContact: null, verifiedApiData: null }) }];
  async function reply(text) {
    const needsVerification = await requiresVerification({ messageText: text });
    console.log(`Requires verification: ${needsVerification}`);
    if (needsVerification) {
      console.log("CCare: ข้อมูลนี้ต้องยืนยันตัวตนก่อนค่ะ ในโหมดทดสอบนี้ไม่มีการเรียกข้อมูลลูกค้า");
      return;
    }
    messages.push({ role: "user", content: text });
    const answer = await aiService.chat({ messages });
    messages.push({ role: "assistant", content: answer });
    console.log(`CCare: ${answer}`);
  }
  const prompt = process.argv.slice(2).join(" ").trim();
  if (prompt) return reply(prompt);
  console.log("Type a message, or /exit to quit. This test does not send LINE messages or access the database.");
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    while (true) {
      const text = (await input.question("You: ")).trim();
      if (text === "/exit") break;
      if (text) await reply(text);
    }
  } finally {
    input.close();
  }
}

main().catch((error) => {
  console.error(`AI test failed: ${error.message}`);
  if (error.cause?.code) console.error(`Network: ${error.cause.code}`);
  process.exitCode = 1;
});
