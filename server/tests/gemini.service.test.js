const test = require("node:test");
const assert = require("node:assert/strict");
const env = require("../config/env");
const gemini = require("../services/gemini.service");

test("Gemini maps chat history and excludes thought text", async (t) => {
  const oldKey = env.geminiApiKey;
  env.geminiApiKey = "test-key";
  t.after(() => { env.geminiApiKey = oldKey; });
  t.mock.method(global, "fetch", async (url, options) => {
    assert.match(url, /:generateContent$/);
    assert.equal(options.headers["x-goog-api-key"], "test-key");
    const body = JSON.parse(options.body);
    assert.deepEqual(body.systemInstruction.parts, [{ text: "Thai support" }]);
    assert.deepEqual(body.contents.map((c) => c.role), ["user", "model", "user"]);
    return { ok: true, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [
      { thought: true, text: "private reasoning" }, { text: "สวัสดีค่ะ" },
    ] } }] }) };
  });
  assert.equal(await gemini.chat({ messages: [
    { role: "system", content: "Thai support" },
    { role: "assistant", content: "Old reply outside history" },
    { role: "user", content: "Hello" },
    { role: "assistant", content: "Hi" },
    { role: "user", content: "Help" },
  ] }), "สวัสดีค่ะ");
});

test("Gemini reports HTTP errors, empty/blocked replies, and timeout", async (t) => {
  const oldKey = env.geminiApiKey;
  env.geminiApiKey = "test-key";
  t.after(() => { env.geminiApiKey = oldKey; });
  const messages = [{ role: "user", content: "Hello" }];
  const fetchMock = t.mock.method(global, "fetch");
  fetchMock.mock.mockImplementation(async () => ({ ok: false, status: 429,
    json: async () => ({ error: { message: "Quota exceeded test-key" } }) }));
  await assert.rejects(gemini.chat({ messages }), (error) =>
    error.statusCode === 429 && !error.message.includes("test-key"));
  fetchMock.mock.mockImplementation(async () => ({ ok: true, json: async () => ({}) }));
  await assert.rejects(gemini.chat({ messages }), /empty response/);
  fetchMock.mock.mockImplementation(async () => ({ ok: true,
    json: async () => ({ promptFeedback: { blockReason: "SAFETY" } }) }));
  await assert.rejects(gemini.chat({ messages }), /SAFETY/);
  fetchMock.mock.mockImplementation((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(Object.assign(new Error(), { name: "AbortError" })));
  }));
  await assert.rejects(gemini.chat({ messages, timeoutMs: 5 }), (error) => error.statusCode === 504);
});
