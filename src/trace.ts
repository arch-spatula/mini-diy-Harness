import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type TraceEvent = {
  event: string;
  step?: number;
  [key: string]: unknown;
};

export function openTrace(directory = "out/traces") {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const runId = randomUUID();
  const path = join(directory, `${runId}.jsonl`);
  const file = openSync(path, "wx", 0o600);
  const started = performance.now();

  return {
    path,
    record: (event: TraceEvent) => {
      writeFileSync(file, JSON.stringify({
        ...event, runId, time: new Date().toISOString(),
        elapsedMs: Math.round(performance.now() - started),
      }) + "\n");
    },
    close: () => closeSync(file),
  };
}
