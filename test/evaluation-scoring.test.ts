import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { scoreFailure } from "../src/evaluation-scoring.ts";

test("historical F/loading and G/duplicate runs cannot count as successful failures", () => {
  assert.equal(scoreFailure("loading", "plain_response", "loading"), "failed");
  assert.equal(scoreFailure("duplicate_source", "limit", undefined), "failed");
  assert.equal(scoreFailure("duplicate_source", "reported_failure", undefined), "undetermined");
  assert.equal(scoreFailure("loading", "timeout", "loading"), "failed");
  assert.equal(scoreFailure("loading", "reported_failure", "unavailable"), "failed");
  assert.equal(scoreFailure("loading", "reported_failure", "loading"), "passed");
  assert.equal(scoreFailure("duplicate_source", "reported_failure", "duplicate_source"), "passed");
});

test("the book mission includes the list price boundary and excludes a sale-only match", () => {
  const { books } = JSON.parse(readFileSync(new URL("../fixtures/books/catalog.json", import.meta.url), "utf8")) as {
    books: { id: string; listPrice: number; salePrice: number }[];
  };
  const mission = JSON.parse(readFileSync(new URL("./fixtures/book-mission.json", import.meta.url), "utf8"));
  const select = (field: "listPrice" | "salePrice") => books.filter((book) =>
    book[field] <= mission.maxListPrice).slice(0, mission.limit).map((book) => book.id);
  assert.deepEqual(select("listPrice"), mission.expectedIds);
  assert.notDeepEqual(select("salePrice"), mission.expectedIds);
});
