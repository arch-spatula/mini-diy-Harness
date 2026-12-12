import { runBookAgent } from "./book-agent.ts";
import { bookScenarios, isBookScenario } from "./book-scenarios.ts";

const scenario = process.argv[3] ?? "price";
if (!isBookScenario(scenario)) throw new Error(`Unknown scenario. Choose from ${Object.keys(bookScenarios).join(", ")}.`);
const target = process.argv[4] ?? "managed";
if (target !== "managed" && target !== "preview") throw new Error("Choose managed or preview.");
if (target === "preview" && scenario !== "price") throw new Error("Preview mode uses the price scenario.");
console.log(await runBookAgent(process.argv[2], undefined, undefined, scenario, undefined, target === "preview"));
