import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { db } from "./store.js";

const execute = promisify(execFile);
const python =
  process.env.CALLSAAR_PYTHON ||
  path.resolve(
    ".venv",
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
let queue = Promise.resolve();

// Run one model at a time. Only the latest save may write a transcript.
export function transcribe(id, revision, filename, language = "auto") {
  queue = queue
    .then(async () => {
      const current = db().prepare(
        "SELECT 1 FROM local_audio WHERE id=? AND revision=? AND state='pending'",
      );
      if (!current.get(id, revision)) return;
      let text = "",
        state = "failed";
      try {
        const result = await execute(
          python,
          ["-I", "-X", "utf8", "server/transcribe.py", filename, language],
          {
            maxBuffer: 32 * 1024 * 1024,
            windowsHide: true,
            env: { ...process.env, HF_HUB_OFFLINE: "1" },
          },
        );
        const segments = JSON.parse(result.stdout);
        text = segments
          .map((segment) => segment.text)
          .join(" ")
          .slice(0, 650);
        if (text || !db().prepare("SELECT 1 FROM timelines WHERE id=?").get(id))
          db()
            .prepare(
              "INSERT OR REPLACE INTO timelines SELECT id,revision,? FROM local_audio WHERE id=? AND revision=?",
            )
            .run(JSON.stringify(segments), id, revision);
        state = text ? "ready" : "silent";
      } catch (e) {
        console.warn("Local transcription unavailable", e.code);
      }
      if (!text) {
        // A failed or silent retry should not erase a usable transcript.
        const restored = db()
          .prepare(
            "UPDATE local_audio SET state='ready', revision=(SELECT revision FROM timelines WHERE id=?) WHERE id=? AND revision=? AND length(transcript)>0 AND EXISTS(SELECT 1 FROM timelines WHERE id=?)",
          )
          .run(id, id, revision, id);
        if (restored.changes) return;
      }
      db()
        .prepare(
          "UPDATE local_audio SET transcript=?,state=? WHERE id=? AND revision=?",
        )
        .run(text, state, id, revision);
    })
    .catch(() => console.warn("Local transcript could not be saved"));
  return queue;
}
