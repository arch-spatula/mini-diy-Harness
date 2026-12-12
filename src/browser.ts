import type { Page } from "playwright";

export type Deal = {
  name: string;
  displayedYield: string | null;
  detailUrl: string | null;
};

export async function readDeals(page: Page, timeout: number): Promise<Deal[]> {
  const cards = page.getByTestId("deal-list").locator("[data-deal]:visible");
  const empty = page.getByTestId("empty-list");
  await cards.first().or(empty).waitFor({ state: "visible", timeout });

  const deals = await cards.evaluateAll((elements) =>
    elements.map((card) => ({
      name: card.querySelector("[data-name]")?.textContent?.trim() ?? "",
      displayedYield: card.querySelector("[data-yield]")?.textContent?.trim() || null,
      detailUrl: card.querySelector<HTMLAnchorElement>("a[data-detail][href]")?.href || null,
    })),
  );
  if (deals.length === 0 && !(await empty.isVisible())) {
    throw new Error("The product list disappeared before it could be read.");
  }
  return deals;
}
