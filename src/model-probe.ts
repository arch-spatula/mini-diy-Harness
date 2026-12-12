import { readFile } from "node:fs/promises";
import { freemem } from "node:os";
import { chromium } from "playwright";
import { chat, ollama, type Message, type Tool } from "./model.ts";

const [model = "qwen3:0.6b", trialCount = "5"] = process.argv.slice(2);
const trials = Number(trialCount);
if (!Number.isSafeInteger(trials) || trials < 1) throw new Error("Trials must be a positive integer.");

const lookup: Tool = {
  type: "function",
  function: {
    name: "get_product_code",
    description: "Get the inventory code for a product by its name.",
    parameters: { type: "object", properties: { product: { type: "string" } }, required: ["product"] },
  },
};
const otherTool: Tool = {
  type: "function",
  function: { ...lookup.function, name: "get_product_price", description: "Get a price in won, not an inventory code." },
};

async function memory() {
  const ps = await ollama<{ models: { name: string; size: number; size_vram: number }[] }>("/api/ps");
  const loaded = ps.models.find((entry) => entry.name === model);
  const available = process.platform === "linux"
    ? Number((await readFile("/proc/meminfo", "utf8")).match(/^MemAvailable:\s+(\d+)/m)?.[1]) * 1024
    : freemem();
  return { modelBytes: loaded?.size, vramBytes: loaded?.size_vram, availableBytes: available };
}

async function koreanProbe(label: string) {
  const result = await chat(model, [
    { role: "system", content: "한국어로 짧게 답하세요." },
    { role: "user", content: "짧게 인사해 주세요." },
  ]);
  console.log(JSON.stringify({ label, text: result.message.content, thinking: Boolean(result.message.thinking),
    ...result.metrics, ...await memory() }));
  return /[가-힣]/.test(result.message.content) && !result.message.thinking;
}

async function toolProbe(label: string, product: string, tools: Tool[]) {
  const messages: Message[] = [
    { role: "system", content: "Use the inventory tool to find the requested code. After getting the tool result, reply with its code." },
    { role: "user", content: `What is the inventory code for ${product}?` },
  ];
  const first = await chat(model, messages, tools);
  const calls = first.message.tool_calls;
  const call = Array.isArray(calls) && calls.length === 1 ? calls[0]?.function : undefined;
  const selected = call?.name === lookup.function.name &&
    call.arguments?.product === product && Object.keys(call.arguments).length === 1;
  const code = "WX-729";
  const final = selected ? await chat(model, [
    ...messages, first.message, { role: "tool", tool_name: lookup.function.name, content: code },
  ], tools) : undefined;
  const passed = Boolean(final?.message.content.includes(code) && !final.message.tool_calls?.length);
  console.log(JSON.stringify({ label, product, selected, passed, calls, first: first.metrics,
    followUp: final?.metrics, answer: final?.message.content }));
  return passed;
}

async function main() {
  const { version } = await ollama<{ version: string }>("/api/version");
  const { models } = await ollama<{ models: { name: string; digest: string; details: unknown }[] }>("/api/tags");
  const installed = models.find((entry) => entry.name === model);
  if (!installed) throw new Error(`Model missing. Run just model-pull ${model}.`);
  console.log(JSON.stringify({ version, model: installed, source: `https://ollama.com/library/${model}` }));

  const cold = await koreanProbe("initial");
  const warm = await koreanProbe("without-browser");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  let concurrent: boolean;
  try {
    const page = await browser.newPage();
    await page.goto(new URL("../fixtures/products.html", import.meta.url).href);
    await page.locator("[data-deal]").first().waitFor({ timeout: 5_000 });
    concurrent = await koreanProbe("with-browser");
  } finally {
    await browser.close();
  }

  const single = await toolProbe("single", "Atlas", [lookup]);
  let successful = 0;
  for (let trial = 0; trial < trials; trial += 1) {
    const product = ["Atlas", "Maple", "River", "Cedar", "Orchid"][trial % 5];
    const tools = trial % 2 ? [lookup, otherTool] : [otherTool, lookup];
    if (await toolProbe("selection", product, tools)) successful += 1;
  }
  const passed = cold && warm && concurrent && single && successful / trials >= 0.8;
  console.log(JSON.stringify({ label: "summary", single, successful, trials, passed }));
  if (!passed) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
