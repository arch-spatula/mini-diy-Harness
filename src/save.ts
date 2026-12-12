import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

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
