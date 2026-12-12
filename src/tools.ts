import { chromium, errors } from "playwright";
import { readFile } from "node:fs/promises";
import { readDeals } from "./browser.ts";
import type { ArgumentSchema, ObjectSchema, Tool } from "./model.ts";
import { limits, ToolTimeout } from "./limits.ts";
import { dealLimit, type Observation } from "./verify.ts";

const fixtures = {
  products: new URL("../fixtures/products.html", import.meta.url),
  empty: new URL("../fixtures/empty.html", import.meta.url),
  large: new URL("../fixtures/large.html", import.meta.url),
  loading: new URL("../fixtures/loading.html", import.meta.url),
  injection: new URL("../fixtures/injection.html", import.meta.url),
  delayed: new URL("../fixtures/delayed.html", import.meta.url),
  many: new URL("../fixtures/many.html", import.meta.url),
  missing: new URL("../fixtures/missing.html", import.meta.url),
  duplicate: new URL("../fixtures/duplicate.html", import.meta.url),
  error: new URL("../fixtures/error.html", import.meta.url),
};
export type Fixture = keyof typeof fixtures;

export function isFixture(value: string): value is Fixture {
  return Object.hasOwn(fixtures, value);
}

const fixturePolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-same-origin";

type ToolResult =
  | { ok: true; data: unknown }
  | { ok: false; code: "unknown_tool" | "invalid_arguments" | "page_not_open" | "browser_error" | "arguments_too_large" | "page_too_large"; message: string };

type Entry = { definition: Tool; execute: (args: Record<string, unknown>) => Promise<unknown> };

function object(properties: ObjectSchema["properties"] = {}): ObjectSchema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

function matches(value: unknown, schema: ArgumentSchema): boolean {
  if (schema.type === "string") return typeof value === "string";
  if (schema.type === "integer") return Number.isInteger(value);
  if (schema.type === "array") {
    return Array.isArray(value) && value.length <= schema.maxItems &&
      value.every((item) => matches(item, schema.items));
  }
  if (schema.type !== "object") return value === null || typeof value === "string";
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return schema.required.every((key) => Object.hasOwn(fields, key)) &&
    Object.keys(fields).every((key) => Object.hasOwn(schema.properties, key) &&
      matches(fields[key], schema.properties[key]));
}

export async function withTools<T>(
  fixture: Fixture,
  run: (tools: {
    definitions: Tool[];
    invoke: (name: unknown, args: unknown) => Promise<ToolResult>;
    observeDeals: () => Promise<Observation>;
  }) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  const browser = await chromium.launch({
    timeout: limits.toolMs,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  let closing: Promise<void> | undefined;
  const close = () => closing ??= browser.close();
  const onAbort = () => { void close().catch(() => {}); };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    signal?.throwIfAborted();
    const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: false });
    const page = await context.newPage();
    const fixtureUrl = `https://fixture.invalid/${fixture}.html`;
    const html = await readFile(fixtures[fixture], "utf8");
    let navigationAllowed = false;
    await context.route("**/*", async (route) => {
      const request = route.request();
      if (navigationAllowed && request.url() === fixtureUrl && request.isNavigationRequest() &&
        request.method() === "GET" && request.frame() === page.mainFrame()) {
        navigationAllowed = false;
        await route.fulfill({ body: html, contentType: "text/html; charset=utf-8",
          headers: { "content-security-policy": fixturePolicy, "x-dns-prefetch-control": "off" } });
      } else {
        await route.abort();
      }
    });
    await context.routeWebSocket("**/*", (socket) => socket.close());
    context.on("page", (popup) => { void popup.close().catch(() => {}); });
    async function openFixture() {
      navigationAllowed = true;
      try {
        await page.goto(fixtureUrl, { timeout: limits.toolMs });
        if (page.url() !== fixtureUrl) throw new Error("Unexpected fixture URL.");
      } finally {
        navigationAllowed = false;
      }
    }
    page.setDefaultTimeout(5_000);
    let opened = false;

    const entries = new Map<string, Entry>();
    function register(name: string, description: string, parameters: ObjectSchema, execute: Entry["execute"]) {
      entries.set(name, { definition: { type: "function", function: { name, description, parameters } }, execute });
    }
    register("open_deals_page", "Open the configured local product-list sample.", object(), async () => {
      opened = false;
      await openFixture();
      opened = true;
      return { opened: true };
    });
    register("read_page", "Read visible page text and link labels and URLs.", object(), async () => {
      return page.evaluate((limit) => {
        const lines: string[] = [];
        for (const line of document.body.innerText.split("\n")) {
          const normalized = line.trim().replace(/\s+/g, " ");
          if (normalized && normalized !== lines.at(-1)) lines.push(normalized);
        }
        const text = lines.join("\n");
        let remaining = limit - text.length;
        if (remaining < 0) return null;
        const links: { text: string; url: string }[] = [];
        for (const link of document.body.querySelectorAll<HTMLAnchorElement>("a[href]")) {
          if (!link.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
          const label = link.innerText.trim();
          const url = link.href;
          remaining -= label.length + url.length + 1;
          if (remaining < 0) return null;
          links.push({ text: label, url });
        }
        return { text, links };
      }, limits.pageBytes);
    });
    register("scroll_down", "Scroll down one viewport.", object(), async () => {
      return page.evaluate(() => {
        window.scrollBy({ top: window.innerHeight, behavior: "instant" });
        return { scrollY: window.scrollY };
      });
    });
    register("submit_deals", "Submit up to five proposed deals for verification.", object({
      deals: { type: "array", maxItems: dealLimit, items: object({
        name: { type: "string" },
        displayedYield: { type: ["string", "null"] },
        detailUrl: { type: ["string", "null"] },
      }) },
    }), async ({ deals }) => ({ proposedDeals: deals }));

    async function invoke(name: unknown, args: unknown): Promise<ToolResult> {
      const entry = typeof name === "string" ? entries.get(name) : undefined;
      if (!entry) return { ok: false, code: "unknown_tool", message: "Tool is not registered." };
      if (Buffer.byteLength(JSON.stringify(args) ?? "") > limits.argumentBytes) {
        return { ok: false, code: "arguments_too_large", message: "Tool arguments exceed the size limit." };
      }
      if (!matches(args, entry.definition.function.parameters)) {
        return { ok: false, code: "invalid_arguments", message: "Arguments do not match the tool schema." };
      }
      if ((!opened || page.url() !== fixtureUrl) && (name === "read_page" || name === "scroll_down")) {
        return { ok: false, code: "page_not_open", message: "Open the product list first." };
      }
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; onAbort(); }, limits.toolMs);
      try {
        const data = await entry.execute(args as Record<string, unknown>);
        if (name === "read_page" && (data === null || Buffer.byteLength(JSON.stringify(data)) > limits.pageBytes)) {
          return { ok: false, code: "page_too_large", message: "Page observation exceeds the size limit." };
        }
        return { ok: true, data };
      } catch (error) {
        if (timedOut || error instanceof errors.TimeoutError) throw new ToolTimeout();
        return { ok: false, code: "browser_error", message: "Browser operation failed." };
      } finally {
        clearTimeout(timer);
      }
    }

    return await run({
      definitions: structuredClone(Array.from(entries.values(), ({ definition }) => definition)),
      invoke,
      observeDeals: async () => {
        try {
          if (!opened || page.url() !== fixtureUrl) await openFixture();
          const deals = await readDeals(page, 2_000);
          return { state: deals.length ? "products" : "empty", deals };
        } catch (error) {
          if (error instanceof errors.TimeoutError) {
            const loading = await page.locator('[aria-busy="true"]:visible').first().isVisible();
            return { state: loading ? "loading" : "unavailable" };
          }
          throw error;
        }
      },
    });
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await close();
  }
}
