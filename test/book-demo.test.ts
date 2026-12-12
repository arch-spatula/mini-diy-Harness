import { test } from "node:test";
import assert from "node:assert/strict";
import { runDemo } from "../src/book-demo.ts";
import type { chat } from "../src/model.ts";

function reply(...calls: unknown[]): typeof chat {
  return async () => ({
    message: { role: "assistant", content: JSON.stringify(calls.shift()) },
    metrics: { elapsedMs: 0, loadMs: 0, inputTokens: 0, outputTokens: 0 },
  });
}

const open = { name: "open_page", arguments: {} };
const read = { name: "read_page", arguments: {} };
const submit = { name: "submit_books", arguments: { ids: ["B02"] } };
const book = { id: "B02", title: "A", listPrice: 30000, salePrice: 27000, detailPath: "/books/B02" };

test("demo rejects unknown tools, extra arguments and out-of-order calls", async () => {
  const store = { open: async () => {}, readBooks: async () => [book] };
  for (const calls of [
    [{ name: "shell", arguments: {} }], [submit], [open, submit],
    [{ ...open, arguments: { url: "https://example.org" } }],
    [open, { ...read, path: "/tmp" }],
    [open, read, { ...submit, arguments: { ids: ["B02"], path: "/tmp" } }],
  ]) {
    await assert.rejects(runDemo(store, AbortSignal.timeout(1000), reply(...calls)), /허용되지/);
  }
  assert.deepEqual(await runDemo(store, AbortSignal.timeout(1000), reply(open, read, submit)), [book]);
});

test("demo rejects an over-budget submission before accepting a verified selection", async () => {
  const store = { open: async () => {}, readBooks: async () => [
    { ...book, id: "B01", listPrice: 33000 }, book,
  ] };
  const wrong = { ...submit, arguments: { ids: ["B01"] } };
  assert.deepEqual(await runDemo(store, AbortSignal.timeout(1000), reply(open, read, wrong, submit)), [book]);
});
