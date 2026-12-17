import { spawn } from "node:child_process";
import path from "node:path";
import { denied, folder, json, user } from "../../../server/store.js";
import { windowsStatus } from "../../../server/windows.js";

let lastLaunch = 0;
export async function POST(req) {
  const account = user(req);
  if (!account) return denied();
  if (
    !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.get("host"))
  )
    return json(
      { error: "Open CallSaar on localhost to use the Windows recorder." },
      403,
    );
  if (await windowsStatus(account.id)) return json({ open: true });
  if (Date.now() - lastLaunch < 5000)
    return json(
      { error: "Windows recorder is opening. Check your taskbar." },
      429,
    );
  lastLaunch = Date.now();
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        path.resolve(".venv/Scripts/pythonw.exe"),
        [path.resolve("server/windows_recorder.py")],
        {
          env: {
            ...process.env,
            CALLSAAR_OWNER: account.id,
            CALLSAAR_DATA_DIR: folder,
          },
          detached: true,
          windowsHide: true,
          stdio: "ignore",
        },
      );
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
    return json({ open: false });
  } catch {
    return json(
      {
        error:
          "Couldn’t open the Windows recorder. Run Record Windows Audio.cmd on this PC.",
      },
      503,
    );
  }
}
