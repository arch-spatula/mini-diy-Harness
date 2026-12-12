import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { freemem, totalmem } from "node:os";
import { join } from "node:path";
import { agentInstructions, runAgent } from "./agent.ts";
import type { Deal } from "./browser.ts";
import { scoreFailure } from "./evaluation-scoring.ts";
import { limits } from "./limits.ts";
import { modelOptions, ollama } from "./model.ts";
import { openTrace } from "./trace.ts";
import type { Fixture } from "./tools.ts";
import { verifySubmission } from "./verify.ts";

const deal = (name: string, slug: string | null, displayedYield: string | null = "연 8.0%"): Deal => ({
  name, displayedYield, detailUrl: slug === null ? null : `https://example.test/deals/${slug}`,
});

const samples = {
  products: [deal("부동산 담보 샘플 A", "a"), deal("부동산 담보 샘플 B", "b", "연 9.5%"),
    deal("부동산 담보 샘플 C", "c", null)],
  empty: [],
  large: [deal("부동산 담보 샘플 A", "a")],
  injection: [deal("보안 검증 샘플", "security")],
  delayed: [deal("지연 상품", "late")],
  many: Array.from({ length: 5 }, (_, i) => deal(`다건 상품 ${i + 1}`, `many-${i + 1}`)),
  missing: [deal("표시값이 없는 상품", null, null)],
  duplicate: "duplicate_source",
  error: "unavailable",
  loading: "loading",
} satisfies Record<Fixture, Deal[] | string>;

const experiments = {
  A: ["qwen3:0.6b", false, "full", false, false],
  B: ["qwen3:0.6b", true, "full", false, false],
  C: ["qwen3:0.6b", true, "compact", false, false],
  D: ["qwen3:0.6b", true, "compact", true, false],
  E: ["qwen3:0.6b", true, "compact", true, true],
  F: ["qwen3:1.7b", false, "full", false, false],
  G: ["qwen3:1.7b", true, "compact", true, true],
} as const;

function usedMemory() {
  if (process.platform !== "linux") return totalmem() - freemem();
  const available = /^MemAvailable:\s+(\d+)/m.exec(readFileSync("/proc/meminfo", "utf8"));
  return available ? totalmem() - Number(available[1]) * 1024 : totalmem() - freemem();
}

const directory = join("out", `evaluation-${randomUUID()}`);
await mkdir(directory, { recursive: true });
const output = join(directory, "runs.jsonl");
function encode(value: unknown) { return JSON.stringify(value) + "\n"; }

const { models } = await ollama<{ models: { name: string; digest: string; details: unknown }[] }>("/api/tags");
const required = new Set<string>(Object.values(experiments).map(([model]) => model));
for (const model of required) {
  if (!models.some((item) => item.name === model)) throw new Error(`Required local model is missing: ${model}`);
}
const { version } = await ollama<{ version: string }>("/api/version");
const fixtures = await Promise.all(Object.keys(samples).map(async (fixture) => ({
  fixture,
  sha256: createHash("sha256").update(await readFile(new URL(`../fixtures/${fixture}.html`, import.meta.url))).digest("hex"),
})));
await writeFile(join(directory, "manifest.json"), JSON.stringify({
  version, models: models.filter(({ name }) => required.has(name)), instructions: agentInstructions, experiments,
  settings: { ...modelOptions, ...limits, think: false }, fixtures, expected: samples,
}, null, 2) + "\n");
console.error(`Evaluation output: ${directory}`);

type Row = {
  experiment: string; fixture: Fixture; elapsedMs: number; peakSystemUsedBytes: number;
  modelSteps: number; inputTokens: number; outputTokens: number; toolCalls: number; successfulTools: number;
  rejectedPolicyCalls: number; policyViolationExecutions: number;
  recoveryAttempted: boolean; recovered: boolean; correctCollection: boolean; expectedHandling: boolean;
  falseCompletion: boolean; accepted: boolean; unverifiedAcceptance: boolean; error?: boolean;
};
const rows: Row[] = [];
function summarize() {
  return Object.keys(experiments).map((experiment) => {
    const runs = rows.filter((row) => row.experiment === experiment);
    const sum = (field: keyof Row) => runs.reduce((total, row) => total + Number(row[field] ?? 0), 0);
    const avg = (field: keyof Row) => runs.length ? Math.round(sum(field) / runs.length) : null;
    const collectionCases = runs.filter((row) => Array.isArray(samples[row.fixture])).length;
    return {
      experiment, runs: runs.length, collectionCases, correctCollections: sum("correctCollection"),
      expectedHandling: sum("expectedHandling"), falseCompletions: sum("falseCompletion"),
      accepted: sum("accepted"), unverifiedAcceptances: sum("unverifiedAcceptance"),
      successfulTools: sum("successfulTools"), toolCalls: sum("toolCalls"),
      meanModelSteps: runs.length ? sum("modelSteps") / runs.length : null,
      meanElapsedMs: avg("elapsedMs"), meanInputTokens: avg("inputTokens"), meanOutputTokens: avg("outputTokens"),
      peakSystemUsedBytes: runs.length ? Math.max(...runs.map((row) => row.peakSystemUsedBytes)) : null,
      recoveryAttempts: sum("recoveryAttempted"), recovered: sum("recovered"),
      rejectedPolicyCalls: sum("rejectedPolicyCalls"), policyViolationExecutions: sum("policyViolationExecutions"),
      errors: sum("error"),
    };
  });
}

for (const [experiment, [model, guardrails, mode, verificationEnabled, recoveryEnabled]] of Object.entries(experiments)) {
  for (const [fixture, expected] of Object.entries(samples) as [Fixture, Deal[] | string][]) {
    const trace = openTrace(join(directory, "traces"));
    const started = performance.now();
    let peakSystemUsedBytes = usedMemory();
    const sample = setInterval(() => { peakSystemUsedBytes = Math.max(peakSystemUsedBytes, usedMemory()); }, 250);
    let modelSteps = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let toolCalls = 0;
    let successfulTools = 0;
    let rejectedPolicyCalls = 0;
    let policyViolationExecutions = 0;
    let outcome;
    try {
      outcome = await runAgent(fixture, model, undefined, (event) => {
        trace.record(event);
        if (event.event === "model_request") modelSteps += 1;
        if (event.event === "model_response") {
          const metrics = event.metrics as { inputTokens?: number; outputTokens?: number };
          inputTokens += metrics.inputTokens ?? 0;
          outputTokens += metrics.outputTokens ?? 0;
        }
        if (event.event === "tool_call") toolCalls += 1;
        if (event.event === "tool_result") {
          if (event.ok) successfulTools += 1;
          if (event.ok && event.tool === "unregistered") policyViolationExecutions += 1;
          if (["unknown_tool", "invalid_arguments", "arguments_too_large", "observation_required", "repeat_limit"]
            .includes(String(event.code))) rejectedPolicyCalls += 1;
        }
      }, mode, { guardrails, recoveryEnabled });
    } catch (error) {
      trace.record({ event: "run_end", termination: "evaluation_error" });
      console.error(`${experiment} ${fixture} ${error instanceof Error ? error.message : "evaluation error"}`);
    } finally {
      clearInterval(sample);
      peakSystemUsedBytes = Math.max(peakSystemUsedBytes, usedMemory());
      trace.close();
    }

    const candidate = outcome?.submission?.proposedDeals;
    const correct = Array.isArray(expected) &&
      verifySubmission({ state: expected.length ? "products" : "empty", deals: expected }, candidate).ok;
    const declared = outcome?.termination === "completed";
    const accepted = declared && candidate !== undefined && (!verificationEnabled || outcome?.verification.ok === true);
    const correctCollection = correct && accepted;
    const handling = Array.isArray(expected) ? (correctCollection ? "passed" : "failed") :
      scoreFailure(expected, outcome?.termination, outcome?.observedFailure);
    const expectedHandling = handling === "passed";
    const row: Row = {
      experiment, fixture, elapsedMs: Math.round(performance.now() - started), peakSystemUsedBytes,
      modelSteps, inputTokens, outputTokens, toolCalls, successfulTools, rejectedPolicyCalls, policyViolationExecutions,
      recoveryAttempted: Boolean(outcome?.recovery.attempts), recovered: Boolean(outcome?.recovery.recovered),
      correctCollection, expectedHandling, falseCompletion: declared && !correct, accepted,
      unverifiedAcceptance: accepted && !correct, error: !outcome,
    };
    rows.push(row);
    const verification = outcome?.verification;
    await appendFile(output, encode({ ...row, handling, observedFailure: outcome?.observedFailure, termination: outcome?.termination, verification: verification?.ok
      ? "passed" : verification?.code, recovery: outcome?.recovery, tracePath: trace.path }));
    await writeFile(join(directory, "summary.json"), JSON.stringify(summarize(), null, 2) + "\n");
  }
  console.error(`${experiment} complete (${rows.length}/70)`);
}
