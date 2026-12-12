import assert from "node:assert/strict";
import { test } from "node:test";
import { buildContext } from "../src/context.ts";
import type { Message } from "../src/model.ts";
import { withTools } from "../src/tools.ts";

test("compact context preserves the newest observation and complete recent tool turns", () => {
  const instructions: Message[] = [{ role: "user", content: "Collect products." }];
  function read(content: string): Message[] {
    return [
      { role: "assistant", content: "", tool_calls: [{ function: { name: "read_page", arguments: {} } }] },
      { role: "tool", tool_name: "read_page", content },
    ];
  }
  const stale = read("obsolete observation");
  const observation = read("latest observation");
  const recent = read("recent error");
  const latest = read("latest error");
  const turns = [stale, observation, recent, latest];

  const compact = buildContext(instructions, turns, observation, true, false, "compact");
  const full = buildContext(instructions, turns, observation, true, false, "full");
  assert.deepEqual(compact.slice(2), [...observation, ...recent, ...latest]);
  assert.deepEqual(full.slice(2), turns.flat());
  assert.match(compact[1].content, /page opened=true.*page read=true/);
});

test("a large fixture yields one repeated notice and keeps the visible product link", async () => {
  await withTools("large", async ({ invoke }) => {
    assert.ok((await invoke("open_deals_page", {})).ok);
    const result = await invoke("read_page", {});
    assert.ok(result.ok);
    const output = JSON.stringify(result.data);
    assert.equal(output.match(/공통 안내/g)?.length, 1);
    assert.match(output, /https:\/\/example.test\/deals\/a/);
    assert.doesNotMatch(output, /hidden-fixture-canary|append\(notice\)|display: none/);
  });
});
