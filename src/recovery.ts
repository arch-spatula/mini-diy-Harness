import type { Verification } from "./verify.ts";

export function recoveryAdvice(failure: Extract<Verification, { ok: false }>, opened: boolean): string | undefined {
  switch (failure.code) {
    case "unavailable":
      return undefined;
    case "loading":
      return opened
        ? "Call read_page again on the current page. Wait for visible products or an explicit empty notice before submitting."
        : "Call open_deals_page, then read_page, and wait for visible products or an explicit empty notice.";
    case "no_submission":
      return opened
        ? "Read the current page and call submit_deals with a deals array in a later turn."
        : "Call open_deals_page, then read_page, then submit_deals with a deals array in a later turn.";
    case "count_mismatch":
      return `Expected ${failure.expectedCount} rows and received ${failure.actualCount}. Read the current page and resubmit the first five products in order, or fewer if the list has fewer.`;
    case "order_mismatch":
      return "Read the current page and resubmit in the displayed order.";
    case "field_mismatch":
      return `Row ${(failure.index ?? 0) + 1} differs from the page at ${failure.field ?? "a required field"}. Read it again and preserve the displayed value.`;
    case "duplicate":
      return "Read the current page and submit each visible product once.";
    case "invalid_url":
      return "Use displayed absolute HTTP or HTTPS URLs, or null when absent.";
    case "too_many_deals":
      return "Resubmit at most the first five displayed products.";
    case "invalid_shape":
      return "Submit a deals array with name, displayedYield and detailUrl on each row. Use null for missing yield or URL.";
  }
}
