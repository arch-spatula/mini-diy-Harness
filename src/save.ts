import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Verification } from "./verify.ts";

export async function saveVerifiedDeals(verification: Verification, directory = "out"): Promise<string | null> {
  if (!verification.ok) return null;
  return writeResult(verification.deals, directory, "deals.json");
}

export async function writeResult(data: unknown, directory: string, filename: string): Promise<string> {
  await mkdir(directory, { recursive: true });
  const path = join(directory, filename);
  const temporaryPath = join(directory, `${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await rename(temporaryPath, path);
    return path;
  } finally {
    await rm(temporaryPath, { force: true });
  }
}
