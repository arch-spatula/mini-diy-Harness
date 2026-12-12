import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { classifyDeclaration, runAgent } from "../src/agent.ts";
import { openTrace } from "../src/trace.ts";

test("completion declarations tolerate punctuation and reject mixed signals", () => {
  assert.equal(classifyDeclaration("DONE."), "completed");
  assert.equal(classifyDeclaration("FAILED. Invalid arguments."), "reported_failure");
  assert.equal(classifyDeclaration("FAILED. Invalid arguments. DONE."), "plain_response");
  assert.equal(classifyDeclaration("I am not done."), "plain_response");
});

test("the loop feeds tool results back and identifies a false completion", async (context) => {
  let turn = 0;
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const { messages, tools } = JSON.parse(String(options.body));
    assert.equal(tools.length, 4);
    assert.equal(messages[0].role, "system");
    assert.equal(messages[1].role, "user");
    turn += 1;
    if (turn === 1) {
      return Response.json({ message: { role: "assistant", content: "secret-response-canary", tool_calls: [
        { function: { name: "open_deals_page", arguments: {} } },
        { function: { name: "secret-tool-canary", arguments: { token: "secret-argument-canary" } } },
        { function: { name: "submit_deals", arguments: { deals: [] } } },
      ] } });
    }
    if (turn === 2) {
      assert.deepEqual(messages.slice(-3).map((message: { tool_name: string }) => message.tool_name),
        ["open_deals_page", "secret-tool-canary", "submit_deals"]);
      assert.equal(JSON.parse(messages.at(-2).content).code, "unknown_tool");
    } else {
      assert.match(messages[2].content, /verification failed \(loading\).*current page/);
    }
    return Response.json({ message: { role: "assistant", content: "DONE" }, eval_count: 2 });
  });

  const directory = await mkdtemp(join(tmpdir(), "mini-diy-trace-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const trace = openTrace(directory);
  const result = await runAgent("loading", "mock", undefined, trace.record).finally(trace.close);
  assert.equal(turn, 3);
  assert.deepEqual(result.recovery, { attempts: 1, recovered: false, stopped: "repeated_failure" });
  assert.equal(result.termination, "completed");
  assert.equal(result.submission, undefined);
  assert.equal(result.toolFailures.at(-1)?.code, "observation_required");
  assert.equal(result.observedCount, null);
  assert.equal(result.falseCompletion, true);
  const contents = await readFile(trace.path, "utf8");
  assert.doesNotMatch(contents, /secret-.*-canary/);
  assert.equal((await stat(trace.path)).mode & 0o777, 0o600);
  const events = contents.trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(new Set(events.map((event) => event.runId)).size, 1);
  assert.equal(events[0].event, "run_start");
  assert.equal(events.find((event) => event.event === "tool_result" && event.index === 1).code, "unknown_tool");
  assert.equal(events.find((event) => event.event === "model_response" && event.step === 2).metrics.outputTokens, 2);
  assert.equal(events.at(-1).falseCompletion, true);
});

test("the loop stops when the caller aborts model inference", async (context) => {
  const controller = new AbortController();
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    assert.ok(options.signal instanceof AbortSignal);
    controller.abort();
    controller.signal.throwIfAborted();
  });
  const result = await runAgent("empty", "mock", controller.signal);
  assert.equal(result.termination, "timeout");
  assert.equal(result.falseCompletion, false);
});

test("the loop enforces repeat and total tool-call budgets", async (context) => {
  context.mock.method(globalThis, "fetch", async () => Response.json({
    message: {
      role: "assistant", content: "",
      tool_calls: Array.from({ length: 16 }, () => ({ function: { name: "scroll_down", arguments: {} } })),
    },
  }));
  const result = await runAgent("empty", "mock");
  assert.equal(result.termination, "limit");
  assert.equal(result.reason, "tool_calls");
  assert.equal(result.toolFailures.length, 15);
  assert.equal(result.toolFailures.filter(({ code }) => code === "repeat_limit").length, 12);
});

test("the loop records the model-step limit", async (context) => {
  const mock = context.mock.method(globalThis, "fetch", async () => Response.json({
    message: { role: "assistant", content: "",
      tool_calls: [{ function: { name: "read_page", arguments: {} } }] },
  }));
  const result = await runAgent("empty", "mock");
  assert.equal(mock.mock.callCount(), 10);
  assert.equal(result.reason, "model_steps");
});

test("agent CLI stores a verified empty list and preserves it when the page is loading", async (context) => {
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const directory = await mkdtemp(join(tmpdir(), "mini-diy-agent-save-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const entry = fileURLToPath(new URL("../src/agent-cli.ts", import.meta.url));
  const modelStub = `
    const turns = [
      ["open_deals_page", "read_page"].map((name) => ({ function: { name, arguments: {} } })),
      [{ function: { name: "submit_deals", arguments: { deals: [] } } }],
      [],
    ];
    globalThis.fetch = async () => {
      const tool_calls = turns.shift() ?? [];
      return Response.json({ message: { role: "assistant", content: tool_calls.length ? "" : "DONE", tool_calls } });
    };
  `;
  const preload = `data:text/javascript,${encodeURIComponent(modelStub)}`;
  const path = join(directory, "out", "deals.json");

  const success = spawnSync(process.execPath, ["--import", preload, entry, "empty", "mock"],
    { cwd: directory, encoding: "utf8" });
  assert.ifError(success.error);
  assert.equal(success.status, 0, success.stderr);
  assert.equal(JSON.parse(success.stdout).savedPath, "out/deals.json");
  const before = await readFile(path, "utf8");
  assert.deepEqual(JSON.parse(before), []);

  const failure = spawnSync(process.execPath, ["--import", preload, entry, "loading", "mock"],
    { cwd: directory, encoding: "utf8" });
  assert.ifError(failure.error);
  assert.equal(failure.status, 1, failure.stderr);
  const result = JSON.parse(failure.stdout);
  assert.equal(result.verification.code, "loading");
  assert.equal(result.falseCompletion, true);
  assert.equal(result.savedPath, null);
  assert.equal(await readFile(path, "utf8"), before);
});

test("the agent rereads a delayed page and replaces a rejected submission", async (context) => {
  const deals = [
    { name: "부동산 담보 샘플 A", displayedYield: "연 8.0%", detailUrl: "https://example.test/deals/a" },
    { name: "부동산 담보 샘플 B", displayedYield: "연 9.5%", detailUrl: "https://example.test/deals/b" },
    { name: "부동산 담보 샘플 C", displayedYield: null, detailUrl: "https://example.test/deals/c" },
  ];
  const turns = [
    [{ name: "open_deals_page", arguments: {} }, { name: "read_page", arguments: {} }],
    [{ name: "submit_deals", arguments: { deals: [] } }],
    [],
    [{ name: "read_page", arguments: {} }],
    [{ name: "submit_deals", arguments: { deals } }],
    [],
  ];
  let step = 0;
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const { messages } = JSON.parse(String(options.body));
    if (step === 3) assert.match(messages[2].content, /Expected 3 rows and received 0/);
    if (step === 4) assert.match(messages.at(-1).content, /부동산 담보 샘플 A/);
    const calls = turns[step++];
    return Response.json({ message: {
      role: "assistant", content: calls.length ? "" : "DONE",
      tool_calls: calls.map((fn) => ({ function: fn })),
    } });
  });
  const events: string[] = [];
  const result = await runAgent("products", "mock", undefined, ({ event }) => events.push(event));
  assert.equal(result.termination, "completed");
  assert.deepEqual(result.verification, { ok: true, deals });
  assert.equal(result.recovery.attempts, 1);
  assert.equal(result.recovery.recovered, true);
  assert.ok(events.includes("recovery_retry") && events.includes("recovery_end"));
});

test("distinct rejected candidates exhaust the two-retry budget", async (context) => {
  const open = { function: { name: "open_deals_page", arguments: {} } };
  const read = { function: { name: "read_page", arguments: {} } };
  const submit = (name: string) => ({
    function: { name: "submit_deals", arguments: { deals: [{ name, displayedYield: null, detailUrl: null }] } },
  });
  const turns = [[open, read], [submit("A")], [], [submit("B")], [], [submit("C")], []];
  let step = 0;
  context.mock.method(globalThis, "fetch", async () => {
    const tool_calls = turns[step++];
    return Response.json({ message: { role: "assistant", content: tool_calls.length ? "" : "DONE", tool_calls } });
  });
  const result = await runAgent("empty", "mock");
  assert.equal(step, 7);
  assert.deepEqual(result.recovery, { attempts: 2, recovered: false, stopped: "retry_limit" });
  assert.equal(result.falseCompletion, true);
});
