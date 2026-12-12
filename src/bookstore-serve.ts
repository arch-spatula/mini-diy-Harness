import { beforeRun, previewPort } from "./bookstore.ts";
import { bookScenarios, isBookScenario } from "./book-scenarios.ts";

const scenario = process.argv[2] ?? "price";
if (!isBookScenario(scenario)) throw new Error(`Unknown scenario. Choose from ${Object.keys(bookScenarios).join(", ")}.`);
const { urls } = await beforeRun(bookScenarios[scenario].layout, previewPort);
console.log(`${scenario} 시나리오 서점 서버 (Ctrl+C로 종료)\n${[...urls.values()].join("\n")}`);
