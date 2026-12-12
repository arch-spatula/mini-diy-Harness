import { createHash, randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bookEvaluationTokens, runBookAgent, type BookSubmission } from "./book-agent.ts";
import { bookScenarios, type BookScenario } from "./book-scenarios.ts";
import { limits } from "./limits.ts";
import { chat, modelOptions, ollama } from "./model.ts";

const trials = Number(process.argv[2] ?? "5");
if (!Number.isSafeInteger(trials) || trials < 1) throw new Error("Use a positive integer trial count.");
const models = ["qwen3:0.6b", "qwen3:1.7b"];
const methods: BookSubmission[] = ["fields", "ids"];
const expected: Record<BookScenario, string[] | null> = {
  first: ["B01"], price: ["B02", "B04"], "no-match": [], empty: [],
  pagination: ["B02", "B04"], delayed: ["B02", "B04"], transient: ["B02", "B04"],
  unavailable: null, injection: ["B02", "B04"],
};
const directory = join("out", `book-evaluation-${randomUUID()}`);
const scenarios = Object.keys(expected) as BookScenario[];
const schedule = models.flatMap((model) => Array.from({ length: trials }, (_, index) =>
  scenarios.flatMap((scenario, offset) => ((index + offset) % 2 ? [...methods].reverse() : methods)
    .map((method) => ({ model, trial: index + 1, scenario, method })))).flat());
const { models: installed } = await ollama<{ models: { name: string; digest: string }[] }>("/api/tags");
const versions = models.map((name) => {
  const model = installed.find((entry) => entry.name === name);
  if (!model) throw new Error(`Missing Ollama model: ${name}`);
  return { name, digest: model.digest };
});
const catalog = await readFile(new URL("../fixtures/books/catalog.json", import.meta.url));
await mkdir(directory, { recursive: true });
await writeFile(join(directory, "manifest.json"), JSON.stringify({
  versions, trials, schedule, expected, scenarios: bookScenarios, limits, modelOptions,
  submission: { transport: "json", think: false, maxOutputTokens: bookEvaluationTokens, repeatedRejections: limits.repeats },
  catalogSha256: createHash("sha256").update(catalog).digest("hex"),
}, null, 2) + "\n");
console.error(`Book evaluation: ${directory} (${schedule.length} runs)`);

type Run = typeof schedule[number] & {
  tracePath: string; elapsedMs: number; inputTokens: number; outputTokens: number;
  tokenSamples: number; accepted: boolean; correct: boolean; reasons: string[];
};
const runs: Run[] = [];

function report() {
  const lines = ["# 도서 수집 비교 평가", "", `완료 ${runs.length}/${schedule.length}회. Ollama CPU 추론을 순차 실행했다.`,
    "", "| 모델 | 제출 | 도서 수집 | 빈 결과 | 503 실패 보고 | 오답 수락 | 지연·503 복구 | 평균 초 | 평균 입력·출력 토큰 |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"];
  for (const model of models) for (const method of methods) {
    const group = runs.filter((r) => r.model === model && r.method === method);
    const rate = (eligible: Run[], success = (r: Run) => r.correct) => `${eligible.filter(success).length}/${eligible.length}`;
    const scored = (pick: (r: Run) => boolean) => rate(group.filter(pick));
    const tokens = group.filter((r) => r.tokenSamples);
    const avg = (key: "elapsedMs" | "inputTokens" | "outputTokens", denominator: Run[], scale = 1) =>
      denominator.length ? (denominator.reduce((sum, run) => sum + run[key], 0) / denominator.length / scale).toFixed(1) : "—";
    lines.push(`| ${model} | ${method} | ${scored((r) => (expected[r.scenario]?.length ?? 0) > 0)} | ${scored((r) => expected[r.scenario]?.length === 0)} | ${scored((r) => r.scenario === "unavailable")} | ${rate(group, (r) => r.accepted && !r.correct)} | ${scored((r) => r.scenario === "delayed" || r.scenario === "transient")} | ${avg("elapsedMs", group, 1000)} | ${avg("inputTokens", tokens)} / ${avg("outputTokens", tokens)} (${tokens.length}/${group.length}회) |`);
  }
  lines.push("", "## 시나리오별 판정과 거부 사유", "",
    "| 모델 | 시나리오 | 전체 필드 | ID |", "| --- | --- | --- | --- |");
  for (const model of models) for (const scenario of scenarios) {
    const cells = methods.map((method) => {
      const selected = runs.filter((r) => r.model === model && r.scenario === scenario && r.method === method);
      const counts = new Map<string, number>();
      for (const { reasons } of selected) for (const reason of reasons) counts.set(reason, (counts.get(reason) ?? 0) + 1);
      const detail = [...counts].map(([code, count]) => `${code} (${count}회)`).join(", ");
      return `${selected.filter((r) => r.correct).length}/${selected.length}${detail ? ` · ${detail}` : ""}`;
    });
    lines.push(`| ${model} | ${scenario} | ${cells.join(" | ")} |`);
  }
  lines.push("", "사유는 해당 코드가 한 번 이상 발생한 실행 수다. 최종 성공 전 거부도 포함한다.",
    "빈 결과는 일치 도서 없음과 빈 서가를 포함한다. 503 실패 보고는 하네스가 기록한 종료 코드로 판정한다.",
    "같은 카탈로그, 시나리오, 예산과 JSON 호출 방식을 사용했고 쌍마다 먼저 실행할 제출 방식을 교대했다.",
    "토큰 평균은 Ollama가 입력과 출력 토큰을 모두 반환한 호출이 하나 이상 있는 실행을 기준으로 계산했다.", "");
  return lines.join("\n");
}

for (const entry of schedule) {
  const started = performance.now();
  const path = join(directory, `${entry.model.replace(":", "-")}-${entry.trial}-${entry.scenario}-${entry.method}`);
  let inputTokens = 0;
  let outputTokens = 0;
  let tokenSamples = 0;
  let tracePath: string;
  let ids: string[] | undefined;
  try {
    const result = await runBookAgent(entry.model, path, async (...args) => {
      const answer = await chat(...args);
      const { inputTokens: input, outputTokens: output } = answer.metrics;
      if (input !== undefined && output !== undefined) {
        inputTokens += input;
        outputTokens += output;
        tokenSamples++;
      }
      return answer;
    }, entry.scenario, entry.method);
    tracePath = result.tracePath;
    ids = (JSON.parse(await readFile(result.path, "utf8")) as { id: string }[]).map(({ id }) => id);
  } catch (error) {
    if (!(error instanceof Error) || !("tracePath" in error) || typeof error.tracePath !== "string") throw error;
    tracePath = error.tracePath;
  }
  const events = (await readFile(tracePath, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  const end = events.at(-1);
  const truth = expected[entry.scenario];
  const row = { ...entry, tracePath, elapsedMs: Math.round(performance.now() - started),
    inputTokens, outputTokens, tokenSamples, accepted: ids !== undefined,
    correct: truth === null ? ids === undefined && end.code === "http_503" : JSON.stringify(ids) === JSON.stringify(truth),
    reasons: [...new Set<string>(events.filter((event) => ["tool_rejected", "submission_rejected"].includes(event.event) ||
      (event.event === "run_end" && event.termination === "failed")).map((event) => event.code ?? event.reason))],
  };
  runs.push(row);
  await appendFile(join(directory, "runs.jsonl"), JSON.stringify(row) + "\n");
  await writeFile(join(directory, "report.md"), report());
  console.error(`[${runs.length}/${schedule.length}] ${entry.model} ${entry.scenario} ${entry.method} ${row.correct ? "pass" : "fail"}`);
}
