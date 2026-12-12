import { beforeRun, previewPort, previewUrl } from "./bookstore.ts";

await beforeRun(previewPort);
console.log(`서점 서버 (Ctrl+C로 종료)\n${previewUrl}`);
