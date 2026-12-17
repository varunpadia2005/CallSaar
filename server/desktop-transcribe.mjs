import path from "node:path";
import { db, folder } from "./store.js";
import { transcribe } from "./transcribe.js";

const [id, revision] = process.argv.slice(2);
const row = db()
  .prepare(
    "SELECT relative FROM local_audio WHERE id=? AND revision=? AND state='pending'",
  )
  .get(id, revision);
if (row && path.dirname(row.relative) === "desktop-inbox") {
  await transcribe(id, revision, path.join(folder, row.relative));
}
