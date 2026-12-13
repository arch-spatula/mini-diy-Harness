import type { ObservedBook } from "./bookstore.ts";

// @verification 시작
export function verifyBooks(books: ObservedBook[], ids: unknown) {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) return { error: "invalid_ids" } as const;
  if (ids.length > 2) return { error: "too_many_books" } as const;
  if (new Set(ids).size !== ids.length) return { error: "duplicate_id" } as const;
  const selected = ids.map((id) => books.find((book) => book.id === id));
  if (selected.some((book) => !book)) return { error: "unobserved_id" } as const;
  const chosen = selected.filter((book) => book !== undefined);
  if (chosen.some((book) => book.listPrice > 30_000)) return { error: "over_price_limit" } as const;
  const expected = books.filter((book) => book.listPrice <= 30_000).slice(0, 2);
  if (chosen.length < expected.length) return { error: "missing_books" } as const;
  if (expected.some((book, index) => book.id !== chosen[index]?.id)) return { error: "wrong_selection_or_order" } as const;
  return { books: chosen } as const;
}
// @verification 끝
