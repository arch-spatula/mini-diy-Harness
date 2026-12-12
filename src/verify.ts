import { isDeepStrictEqual } from "node:util";
import type { Deal } from "./browser.ts";

export const dealLimit = 5;

export type Observation =
  | { state: "products" | "empty"; deals: Deal[] }
  | { state: "loading" | "unavailable" };

export type Verification =
  | { ok: true; deals: Deal[] }
  | { ok: false; code: "no_submission" | "invalid_shape" | "too_many_deals" | "invalid_url" |
      "duplicate" | "loading" | "unavailable" | "count_mismatch" | "order_mismatch" | "field_mismatch";
      index?: number; field?: keyof Deal; expectedCount?: number; actualCount?: number };

const fields = ["name", "displayedYield", "detailUrl"] as const;

function isDeal(value: unknown): value is Deal {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === fields.length && fields.every((field) => Object.hasOwn(row, field)) &&
    typeof row.name === "string" && row.name.trim().length > 0 &&
    (typeof row.displayedYield === "string" || row.displayedYield === null) &&
    (typeof row.detailUrl === "string" || row.detailUrl === null);
}

export function verifySubmission(observation: Observation, proposed: unknown): Verification {
  if (!("deals" in observation)) return { ok: false, code: observation.state };
  if (proposed === undefined) return { ok: false, code: "no_submission" };
  if (!Array.isArray(proposed)) return { ok: false, code: "invalid_shape" };
  if (proposed.length > dealLimit) return { ok: false, code: "too_many_deals" };

  const identities = new Set<string>();
  const deals: Deal[] = [];
  for (const [index, row] of proposed.entries()) {
    if (!isDeal(row)) return { ok: false, code: "invalid_shape", index };
    const url = row.detailUrl === null ? null : URL.parse(row.detailUrl);
    if (row.detailUrl !== null) {
      if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        return { ok: false, code: "invalid_url", index, field: "detailUrl" };
      }
    }
    const key = url ? `url:${url.href}` : `name:${row.name}`;
    if (identities.has(key)) return { ok: false, code: "duplicate", index };
    identities.add(key);
    deals.push(row);
  }

  const expected = observation.deals.slice(0, dealLimit);
  if (deals.length !== expected.length) {
    return { ok: false, code: "count_mismatch", expectedCount: expected.length, actualCount: deals.length };
  }
  for (const [index, row] of deals.entries()) {
    if (isDeepStrictEqual(row, expected[index])) continue;
    if (expected.some((item) => isDeepStrictEqual(item, row))) {
      return { ok: false, code: "order_mismatch", index };
    }
    return { ok: false, code: "field_mismatch", index, field: fields.find((field) => row[field] !== expected[index][field]) };
  }
  return { ok: true, deals };
}
