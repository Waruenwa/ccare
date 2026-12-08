const env = require("../config/env");
const ollama = require("./ollama.service");
const gemini = require("./gemini.service");

async function chat(options) {
  if (env.aiProvider === "gemini") return gemini.chat(options);
  if (env.aiProvider === "ollama") return ollama.chat(options);
  throw new Error("AI_PROVIDER must be ollama or gemini");
}

module.exports = { chat };
