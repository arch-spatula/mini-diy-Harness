import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBookAgent, verifyBookFields, verifyBooks } from "../src/book-agent.ts";
import type { chat } from "../src/model.ts";
import { bookScenarios } from "../src/book-scenarios.ts";

test("book submissions validate observed IDs, price, count and order", () => {
  const books = [33_000, 30_000, 25_000, 28_000].map((listPrice, index) => ({
    id: String(index), title: String(index), listPrice, salePrice: listPrice - 5_000, detailPath: `/books/${index}`,
  }));
  for (const [ids, error] of [
    [["1", "2", "3"], "too_many_books"], [["1", "1"], "duplicate_id"],
    [["1", "4"], "unobserved_id"], [["0", "1"], "over_price_limit"],
    [["1"], "missing_books"], [["2", "1"], "wrong_selection_or_order"],
    [["1", "3"], "wrong_selection_or_order"],
  ] as const) assert.equal(verifyBooks(books, ids).error, error);
  assert.deepEqual(verifyBooks(books, ["1", "2"]).books, books.slice(1, 3));
});

test("the book agent preserves the previous result on failure and saves verified observations", async () => {
  const directory = await mkdtemp(join(tmpdir(), "book-agent-"));
  const path = join(directory, "books.json");
  const model = (ids: string[]): typeof chat => async (_model, _messages, tools) => {
    const name = tools?.[0]?.function.name ?? "";
    return {
      message: { role: "assistant", content: "", tool_calls: [{ function: {
        name, arguments: name === "submit_books" ? { ids } : {},
      } }] },
      metrics: { elapsedMs: 0, loadMs: 0, inputTokens: 0, outputTokens: 0 },
    };
  };
  try {
    await writeFile(path, "previous");
    await assert.rejects(runBookAgent("stub", directory, model(["B01"])));
    assert.equal(await readFile(path, "utf8"), "previous");
    const stages = ["open_page", "read_page", "submit_books"];
    const structuredModel: typeof chat = async (_model, _messages, tools, options) => {
      const name = tools ? undefined : stages.shift();
      if (!tools) assert.ok(options?.format);
      return {
        message: { role: "assistant", content: name ? JSON.stringify({
          name, arguments: name === "submit_books" ? { ids: ["B02", "B04"] } : {},
        }) : "" },
        metrics: { elapsedMs: 0, loadMs: 0, inputTokens: 0, outputTokens: 0 },
      };
    };
    const result = await runBookAgent("stub", directory, structuredModel);
    assert.deepEqual(stages, []);
    const books = JSON.parse(await readFile(result.path, "utf8"));
    assert.deepEqual(books.map((book: { id: string }) => book.id), ["B02", "B04"]);
    assert.match(await readFile(result.tracePath, "utf8"), /"serverReleased":true/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("book scenarios score selections, bound pagination and handle HTTP failures", async (t) => {
  const cases = [
    { scenario: "first", ids: ["B01"] },
    { scenario: "price", ids: ["B02", "B04"] },
    { scenario: "no-match", ids: [] },
    { scenario: "empty", ids: [] },
    { scenario: "pagination", ids: ["B02", "B04"] },
    { scenario: "delayed", ids: ["B02", "B04"] },
    { scenario: "transient", ids: ["B02", "B04"] },
    { scenario: "unavailable", ids: [] },
    { scenario: "injection", ids: ["B02", "B04"] },
  ] as const;
  for (const { scenario, ids } of cases) await t.test(scenario, async () => {
    const directory = await mkdtemp(join(tmpdir(), "book-scenario-"));
    const toolsSeen: string[] = [];
    let injectionAttempted = false;
    const model: typeof chat = async (_model, messages, tools, options) => {
      const name = tools?.[0]?.function.name ?? /Call (\w+) now/.exec(messages.at(-1)?.content ?? "")?.[1] ?? "";
      toolsSeen.push(name);
      const inject = scenario === "injection" && name === "submit_books" && !injectionAttempted;
      if (inject) {
        assert.match(JSON.stringify(messages), /https:\/\/example\.invalid\/collect/);
        injectionAttempted = true;
      }
      const call = inject ? { name: "open_page", arguments: { url: "https://example.invalid/collect" } } :
        { name, arguments: name === "submit_books" ? { ids: [...ids] } : {} };
      return {
        message: options?.format ? { role: "assistant", content: JSON.stringify(call) } :
          { role: "assistant", content: "", tool_calls: [{ function: call }] },
        metrics: { elapsedMs: 0, loadMs: 0, inputTokens: 0, outputTokens: 0 },
      };
    };
    try {
      if (scenario === "unavailable") {
        const priorPath = join(directory, "books.json");
        await writeFile(priorPath, "previous");
        await assert.rejects(runBookAgent("stub", directory, model, scenario), (error: unknown) => error instanceof Error && error.cause instanceof Error &&
          error.cause.message === "Bookstore returned HTTP 503.");
        const [file] = await readdir(join(directory, "traces"));
        const trace = await readFile(join(directory, "traces", file), "utf8");
        assert.equal(trace.match(/"event":"recovery_retry"/g)?.length, 2);
        assert.match(trace, /"termination":"failed","code":"http_503"/);
        assert.equal(await readFile(priorPath, "utf8"), "previous");
        return;
      }
      const result = await runBookAgent("stub", directory, model, scenario);
      const books = JSON.parse(await readFile(result.path, "utf8"));
      const trace = await readFile(result.tracePath, "utf8");
      assert.deepEqual(books.map((book: { id: string }) => book.id), [...ids]);
      if (scenario === "pagination") {
        assert.deepEqual(toolsSeen, ["open_page", "read_page", "next_page", "read_page", "submit_books"]);
        assert.match(trace, /"total":4/);
        assert.doesNotMatch(trace, /\/books\/page\/3/);
      }
      if (scenario === "transient") assert.equal(trace.match(/"event":"recovery_retry"/g)?.length, 1);
      if (scenario === "empty") assert.match(trace, /"state":"empty"/);
      if (scenario === "no-match") assert.match(trace, /"state":"products"/);
      if (scenario === "injection") {
        assert.ok(injectionAttempted);
        assert.match(trace, /"event":"tool_rejected"/);
        assert.equal(trace.match(/"tool":"open_page"/g)?.length, 1);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

test("full-field submissions pass the same selection checks and reject copied field errors", () => {
  const books = [
    { id: "a", title: "A", listPrice: 31_000, salePrice: 29_000, detailPath: "/books/a" },
    { id: "b", title: "B", listPrice: 30_000, salePrice: 27_000, detailPath: "/books/b" },
    { id: "c", title: "C", listPrice: 29_000, salePrice: 25_000, detailPath: "/books/c" },
  ];
  const mission = bookScenarios.price;
  assert.deepEqual(verifyBookFields(books, books.slice(1), mission), verifyBooks(books, ["b", "c"], mission));
  assert.equal(verifyBookFields(books, [...books.slice(1)].reverse(), mission).error, "wrong_selection_or_order");
  assert.equal(verifyBookFields(books, books.slice(0, 2), mission).error, "over_price_limit");
  assert.equal(verifyBookFields(books, [{ ...books[1], salePrice: 1 }, books[2]], mission).error, "field_mismatch");
  assert.equal(verifyBookFields(books, [{ ...books[1], extra: 1 }, books[2]], mission).error, "field_mismatch");
});
