import { chromium, errors } from "playwright";
import { readDeals } from "./browser.ts";
import { saveVerifiedDeals } from "./save.ts";
import { dealLimit, verifySubmission } from "./verify.ts";

async function main(): Promise<void> {
  const scenario = process.argv[2] ?? "products";
  if (scenario !== "products" && scenario !== "empty" && scenario !== "loading") {
    throw new Error("Usage: pnpm run demo [products|empty|loading]");
  }

  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });

  try {
    const page = await browser.newPage();
    const fixture = new URL(`../fixtures/${scenario}.html`, import.meta.url);
    await page.goto(fixture.href, { timeout: 5_000 });
    const observed = await readDeals(page, 2_000);
    const proposed = observed.slice(0, dealLimit);
    const verification = verifySubmission({ state: observed.length ? "products" : "empty", deals: observed }, proposed);
    if (!verification.ok) throw new Error(verification.code);
    await saveVerifiedDeals(verification);
    console.log(`Saved ${proposed.length} deals to out/deals.json.`);
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof errors.TimeoutError) {
    console.error("Timed out waiting for the product list or the empty state.");
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
