import assert from "node:assert/strict";
import { test } from "node:test";
import { chat } from "../src/model.ts";

test("chat sends local nonstreaming messages and exposes token counts", async (context) => {
  const messages = [{ role: "user", content: "안녕하세요" }] as const;
  context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    const body = JSON.parse(String(options.body));
    assert.deepEqual(body.messages, messages);
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    return Response.json({
      message: { role: "assistant", content: "안녕하세요" },
      prompt_eval_count: 20,
      eval_count: 4,
    });
  });
  const result = await chat("qwen3:0.6b", [...messages]);
  assert.equal(result.message.content, "안녕하세요");
  assert.equal(result.metrics.inputTokens, 20);
  assert.equal(result.metrics.outputTokens, 4);
});

test("chat reports an HTTP failure", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response("model unavailable", { status: 404 }));
  await assert.rejects(chat("qwen3:0.6b", []), /HTTP 404: model unavailable/);
});
