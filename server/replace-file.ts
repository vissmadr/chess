import { renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export function replaceFile(path: string, text: string) {
  const temp = join(dirname(path), ".chess-" + crypto.randomUUID() + ".tmp");
  try {
    writeFileSync(temp, text, { flag: "wx", mode: 0o600, flush: true });
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}
