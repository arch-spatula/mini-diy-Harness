import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { saveVerifiedDeals } from "../src/save.ts";
import { verifySubmission } from "../src/verify.ts";

const deals = Array.from({ length: 10 }, (_, index) => ({
  name: `상품 ${index}`, displayedYield: "연 8%", detailUrl: `https://example.test/deals/${index}`,
}));
const observed = { state: "products" as const, deals };
const firstFive = deals.slice(0, 5);

test("verification checks the top five, shape, URL, identity, order, and values", () => {
  assert.deepEqual(verifySubmission(observed, firstFive), { ok: true, deals: firstFive });
  assert.deepEqual(verifySubmission(observed, { deals: [] }), { ok: false, code: "invalid_shape" });
  assert.deepEqual(verifySubmission(observed, deals), { ok: false, code: "too_many_deals" });
  assert.deepEqual(verifySubmission(observed, [{ name: "상품" }]), { ok: false, code: "invalid_shape", index: 0 });
  assert.deepEqual(verifySubmission(observed, [{ ...deals[0], detailUrl: "file:///tmp/deal" }]),
    { ok: false, code: "invalid_url", index: 0, field: "detailUrl" });
  assert.deepEqual(verifySubmission(observed, [deals[0], { ...deals[0], name: "다른 이름" }]),
    { ok: false, code: "duplicate", index: 1 });
  assert.deepEqual(verifySubmission(observed, firstFive.toReversed()), { ok: false, code: "order_mismatch", index: 0 });
  assert.deepEqual(verifySubmission(observed, [{ ...deals[0], displayedYield: null }, ...firstFive.slice(1)]),
    { ok: false, code: "field_mismatch", index: 0, field: "displayedYield" });
});

test("only a verified result can replace an existing file", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "mini-diy-verified-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "deals.json");
  assert.equal(await saveVerifiedDeals(verifySubmission(observed, firstFive), directory), path);
  const loading = verifySubmission({ state: "loading" }, []);
  assert.deepEqual(loading, { ok: false, code: "loading" });
  assert.equal(await saveVerifiedDeals(loading, directory), null);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), firstFive);
  assert.equal(await saveVerifiedDeals(verifySubmission({ state: "empty", deals: [] }, []), directory), path);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), []);
  assert.deepEqual(await readdir(directory), ["deals.json"]);
});
