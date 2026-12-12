import assert from "node:assert/strict";
import { test } from "node:test";
import { checkListingPolicy } from "../src/live-policy.ts";

const restriction = "/deals/real-estate-special/*";

test("the announced crawler restriction matches the listing path", () => {
  assert.deepEqual(checkListingPolicy(`User-agent: *\nDisallow: ${restriction}\nDisallow: /*?*`),
    { allowed: false, rule: restriction });
});

test("the listing check handles a more specific allow and separate crawler groups", () => {
  const path = "/deals/real-estate-special/$";
  assert.deepEqual(checkListingPolicy(`User-agent: *\nDisallow: /deals/*\nAllow: ${path}`),
    { allowed: true, rule: path });
  assert.deepEqual(checkListingPolicy(`User-agent: OtherBot\nDisallow: /\nUser-agent: *\nDisallow: /private/`),
    { allowed: true, rule: null });
});
