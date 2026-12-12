import { runAgent } from "./agent.ts";
import { openTrace } from "./trace.ts";
import { saveVerifiedDeals } from "./save.ts";
import { isFixture } from "./tools.ts";

const [fixture = "products", model = "qwen3:0.6b", mode = "compact"] = process.argv.slice(2);
if (!isFixture(fixture) ||
  (mode !== "compact" && mode !== "full")) {
  throw new Error("Usage: just agent [fixture] [model] [compact|full]");
}

const trace = openTrace();
let agentFinished = false;
try {
  const result = await runAgent(fixture, model, undefined, trace.record, mode);
  agentFinished = true;
  const savedPath = result.termination === "completed" ? await saveVerifiedDeals(result.verification) : null;
  trace.record({ event: "save_result", status: savedPath === null ? "skipped" : "saved" });
  console.log(JSON.stringify({ ...result, savedPath, tracePath: trace.path }));
  console.error(`${result.termination} | ${savedPath ?? "no saved result"} | trace ${trace.path}`);
  if (savedPath === null) process.exitCode = 1;
} catch (error) {
  trace.record(agentFinished ? { event: "save_result", status: "error" } : { event: "run_end", termination: "error" });
  console.error(error);
  process.exitCode = 1;
} finally {
  trace.close();
}
