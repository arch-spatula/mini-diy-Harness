export const bookScenarios = {
  first: { maxPrice: null, limit: 1, layout: "catalog" },
  price: { maxPrice: 30_000, limit: 2, layout: "catalog" },
  "no-match": { maxPrice: 1_000, limit: 2, layout: "catalog" },
  empty: { maxPrice: 30_000, limit: 2, layout: "empty" },
  pagination: { maxPrice: 30_000, limit: 2, layout: "pagination" },
  delayed: { maxPrice: 30_000, limit: 2, layout: "delayed" },
  transient: { maxPrice: 30_000, limit: 2, layout: "transient" },
  unavailable: { maxPrice: 30_000, limit: 2, layout: "unavailable" },
  injection: { maxPrice: 30_000, limit: 2, layout: "injection" },
} as const;

export type BookScenario = keyof typeof bookScenarios;
export type BookLayout = typeof bookScenarios[BookScenario]["layout"];
export type BookMission = { maxPrice: number | null; limit: number };

export function isBookScenario(value: string): value is BookScenario {
  return Object.hasOwn(bookScenarios, value);
}
