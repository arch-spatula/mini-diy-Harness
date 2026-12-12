import assert from "node:assert/strict";
import { test } from "node:test";
import { withTools } from "../src/tools.ts";

test("registered browser tools open, observe, scroll, and accept a result candidate", async () => {
  await withTools("products", async ({ definitions, invoke }) => {
    assert.deepEqual(definitions.map(({ function: tool }) => tool.name),
      ["open_deals_page", "read_page", "scroll_down", "submit_deals"]);
    assert.deepEqual(await invoke("open_deals_page", {}), { ok: true, data: { opened: true } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const read = await invoke("read_page", {});
    assert.ok(read.ok);
    assert.match(JSON.stringify(read.data), /부동산 담보 샘플 A/);
    assert.match(JSON.stringify(read.data), /https:\/\/example.test\/deals\/a/);
    assert.ok((await invoke("scroll_down", {})).ok);
    const deals = [{ name: "샘플", displayedYield: null, detailUrl: null }];
    assert.deepEqual(await invoke("submit_deals", { deals }), { ok: true, data: { proposedDeals: deals } });
  });
});

test("calling unregistered tools and passing extra or malformed arguments fails closed", async () => {
  await withTools("loading", async ({ invoke }) => {
    for (const name of ["toString", "navigate", "execute_shell"]) {
      assert.match(JSON.stringify(await invoke(name, {})), /unknown_tool/);
    }
    for (const [name, args] of [
      ["open_deals_page", { url: "https://example.test" }],
      ["scroll_down", { pixels: 100 }],
      ["submit_deals", { deals: [{ name: "상품" }] }],
      ["submit_deals", { deals: Array(6).fill({ name: "상품", displayedYield: null, detailUrl: null }) }],
      ["submit_deals", { deals: [], path: "other.json" }],
    ] as const) {
      assert.match(JSON.stringify(await invoke(name, args)), /invalid_arguments/);
    }
    assert.match(JSON.stringify(await invoke("read_page", {})), /page_not_open/);
    assert.match(JSON.stringify(await invoke("submit_deals", {
      deals: [{ name: "가".repeat(4_096), displayedYield: null, detailUrl: null }],
    })), /arguments_too_large/);
    assert.ok((await invoke("open_deals_page", {})).ok);
    assert.match(JSON.stringify(await invoke("read_page", {})), /불러오는 중/);
  });
});
