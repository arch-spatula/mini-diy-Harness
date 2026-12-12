import assert from "node:assert/strict";
import test from "node:test";
import { withBookstore } from "../src/bookstore.ts";

test("bookstore serves the catalog and details on isolated ports and releases both", async () => {
  const urls = await withBookstore(async (first) => {
    await first.open();
    const listing = first.url();
    assert.match(await first.readText(), /파이썬 AI 애플리케이션 개발/);
    await first.open("/books/B02");
    assert.match(await first.readText(), /정가 30,000원/);
    assert.match(await first.readText(), /판매가 27,000원/);
    for (const path of ["https://example.com/books", "/books/B99", "/books?query=1"]) {
      await assert.rejects(first.open(path), /not registered/);
    }
    const secondUrl = await withBookstore(async (second) => {
      await second.open();
      assert.notEqual(second.url(), listing);
      assert.equal((await fetch(second.url(), { method: "POST" })).status, 405);
      return second.url();
    });
    await assert.rejects(fetch(secondUrl));
    assert.equal((await fetch(listing)).status, 200);
    return [listing, secondUrl];
  });
  for (const url of urls) await assert.rejects(fetch(url));
});

test("bookstore releases its port after callback failure and cancellation", async () => {
  let url = "";
  await assert.rejects(withBookstore(async (store) => {
    await store.open();
    url = store.url();
    throw new Error("run failed");
  }), /run failed/);
  await assert.rejects(fetch(url));

  for (const reason of [new DOMException("Cancelled", "AbortError"), new DOMException("Deadline", "TimeoutError")]) {
    const controller = new AbortController();
    url = "";
    await assert.rejects(withBookstore(async (store) => {
      await store.open();
      url = store.url();
      controller.abort(reason);
      await new Promise<never>(() => {});
    }, controller.signal), { name: reason.name });
    assert.ok(url);
    await assert.rejects(fetch(url));
  }
});

test("a browser launch error does not prevent a subsequent bookstore run", async () => {
  const original = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = "/dev/null/missing-chromium";
  try {
    await assert.rejects(withBookstore(async () => assert.fail("run started without a browser")), /executable/);
  } finally {
    if (original === undefined) delete process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
    else process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = original;
  }
  await withBookstore(async (store) => {
    await store.open();
    assert.match(await store.readText(), /IT 도서 목록/);
  });
});
