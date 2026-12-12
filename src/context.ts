import type { Message } from "./model.ts";

export type ContextMode = "compact" | "full";

const historyBytes = 10_240;

export function buildContext(instructions: Message[], turns: Message[][], latestRead: Message[] | undefined,
  opened: boolean, submitted: boolean, mode: ContextMode,
): Message[] {
  const progress: Message = {
    role: "system",
    content: `Harness progress: page opened=${opened}; page read=${latestRead !== undefined}; candidate submitted=${submitted}.`,
  };
  if (mode === "full") return [...instructions, progress, ...turns.flat()];

  const latest = turns.at(-1);
  const retained = new Set(turns.filter((turn) => turn === latest || turn === latestRead));
  let bytes = Buffer.byteLength(JSON.stringify([...retained]));
  for (const turn of turns.slice(-2).reverse()) {
    if (retained.has(turn)) continue;
    const size = Buffer.byteLength(JSON.stringify(turn));
    if (bytes + size > historyBytes) continue;
    retained.add(turn);
    bytes += size;
  }
  return [...instructions, progress, ...turns.filter((turn) => retained.has(turn)).flat()];
}
