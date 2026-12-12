import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { verifySubmission } from "../src/verify.ts";

const entry = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const products = [
  { name: "부동산 담보 샘플 A", displayedYield: "연 8.0%", detailUrl: "https://example.test/deals/a" },
  { name: "부동산 담보 샘플 B", displayedYield: "연 9.5%", detailUrl: "https://example.test/deals/b" },
  { name: "부동산 담보 샘플 C", displayedYield: null, detailUrl: "https://example.test/deals/c" },
];

for (const [scenario, expected] of [["products", products], ["empty", []]] as const) {
  test(`${scenario} saves the visible products`, async (context) => {
    const cwd = await mkdtemp(join(tmpdir(), "mini-diy-harness-"));
    context.after(() => rm(cwd, { recursive: true, force: true }));

    const result = spawnSync(process.execPath, [entry, scenario], { cwd, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(await readFile(join(cwd, "out/deals.json"), "utf8")), expected);
  });
}

test("a loading screen times out without writing a result", async (context) => {
  const cwd = await mkdtemp(join(tmpdir(), "mini-diy-harness-"));
  context.after(() => rm(cwd, { recursive: true, force: true }));

  const result = spawnSync(process.execPath, [entry, "loading"], { cwd, encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Timed out waiting for the product list or the empty state/);
  await assert.rejects(readFile(join(cwd, "out/deals.json")), { code: "ENOENT" });
});

test("verification rejects a premature empty result", () => {
  assert.deepEqual(verifySubmission({ state: "products", deals: products }, []),
    { ok: false, code: "count_mismatch", expectedCount: 3, actualCount: 0 });
});
