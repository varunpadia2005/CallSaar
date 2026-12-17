import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { folder } from "./store.js";

export async function windowsStatus(owner) {
  const file = path.join(folder, "windows-" + owner + ".json");
  try {
    const { mtimeMs } = await stat(file);
    const { seconds, peaks } = JSON.parse(await readFile(file, "utf8"));
    if (Date.now() - mtimeMs > (peaks ? 1500 : 5500)) return null;
    if (!peaks) return { recording: false };
    return { recording: true, seconds, peaks };
  } catch {
    return null;
  }
}
