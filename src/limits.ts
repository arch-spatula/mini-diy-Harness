export const limits = {
  modelSteps: 10,
  toolCalls: 15,
  repeats: 3,
  recoveryAttempts: 2,
  runMs: 60_000,
  modelMs: 20_000,
  toolMs: 5_000,
  argumentBytes: 8_192,
  pageBytes: 8_192,
  outputTokens: 512,
};

export class ToolTimeout extends Error {}
