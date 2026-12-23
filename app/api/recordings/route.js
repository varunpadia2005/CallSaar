import { createReadStream, createWriteStream } from "node:fs";
import { after } from "next/server";
import { transcribe } from "../../../server/transcribe.js";
import { unlink, stat, mkdir, rename } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import {
  folder,
  db,
  random,
  json,
  user,
  denied,
} from "../../../server/store.js";
import { audioType } from "../../audio.js";
import { windowsStatus } from "../../../server/windows.js";

const file = (row) => path.join(folder, row.relative || row.id + ".audio");
const fields = "r.id,name,size,created,notes,relative,state,transcript";
const records =
  " FROM recordings r LEFT JOIN local_audio a ON r.id=a.id WHERE owner=?";
function metadata(row) {
  return {
    relative: row.relative,
    transcript: row.transcript,
    state: row.state,
  };
}
function owned(req, owner) {
  const id = new URL(req.url).searchParams.get("id");
  return db()
    .prepare("SELECT " + fields + ",mime" + records + " AND r.id=?")
    .get(owner, id);
}
const missing = () => json({ error: "Recording not found." }, 404);
export async function GET(req) {
  const account = user(req);
  if (!account) return denied();
  const params = new URL(req.url).searchParams;
  if (params.has("desktop")) {
    const row = db()
      .prepare(
        "SELECT " +
          fields +
          records +
          " AND relative LIKE 'desktop-inbox%' ORDER BY created DESC LIMIT 1",
      )
      .get(account.id);
    return json({
      windows: await windowsStatus(account.id),
      latest: row ? { ...row, notes: JSON.parse(row.notes) } : null,
    });
  }
  if (!params.has("id")) {
    const offset = Math.max(0, Number.parseInt(params.get("offset")) || 0);
    const query = params.get("q")?.trim().slice(0, 180);
    const rows = query
      ? db()
          .prepare(
            `
      SELECT ${fields},
       (SELECT value FROM json_each(t.segments)
        WHERE instr(lower(json_extract(value,'$.text')),lower($q)) LIMIT 1) AS hit
      FROM recordings r LEFT JOIN local_audio a ON r.id=a.id
      LEFT JOIN timelines t ON t.id=a.id AND t.revision=a.revision
      WHERE r.owner=$owner AND (instr(lower(name),lower($q))
       OR instr(lower(transcript),lower($q))
       OR EXISTS (SELECT 1 FROM json_tree(notes) WHERE type='text' AND instr(lower(value),lower($q)))
       OR hit IS NOT NULL)
      ORDER BY created DESC,r.id LIMIT 21 OFFSET $offset`,
          )
          .all({ q: query, owner: account.id, offset })
      : db()
          .prepare(
            "SELECT " +
              fields +
              records +
              " ORDER BY created DESC,r.id LIMIT 21 OFFSET ?",
          )
          .all(account.id, offset);
    return json({
      more: rows.length > 20,
      items: rows.slice(0, 20).map((r) => ({
        ...r,
        hit: r.hit ? JSON.parse(r.hit) : null,
        notes: JSON.parse(r.notes),
      })),
    });
  }
  const row = owned(req, account.id);
  if (row && params.has("info")) {
    const timeline = db()
      .prepare(
        "SELECT segments FROM timelines JOIN local_audio USING(id,revision) WHERE id=?",
      )
      .get(row.id);
    return json({
      ...metadata(row),
      segments: timeline ? JSON.parse(timeline.segments) : null,
    });
  }
  if (!row || !(await stat(file(row)).catch(() => null))) return missing();
  const range = req.headers.get("range");
  let start = 0,
    end = row.size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2]))
      return new Response(null, { status: 416 });
    start = match[1]
      ? Number(match[1])
      : Math.max(0, row.size - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + row.size },
      });
  }
  return new Response(
    Readable.toWeb(createReadStream(file(row), { start, end })),
    {
      status: range ? 206 : 200,
      headers: {
        "Content-Type": row.mime,
        "Content-Length": String(end - start + 1),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        ...(range
          ? { "Content-Range": "bytes " + start + "-" + end + "/" + row.size }
          : {}),
      },
    },
  );
}
export async function POST(req) {
  const account = user(req);
  if (!account) return denied();
  const name = new URL(req.url).searchParams.get("name") || "";
  const mime = audioType({ name, type: req.headers.get("content-type") });
  const size = Number(req.headers.get("content-length"));
  if (
    !name ||
    name.length > 300 ||
    !mime ||
    !req.body ||
    !Number.isSafeInteger(size) ||
    size < 1
  )
    return json({ error: "Choose a supported audio file." }, 400);
  const params = new URL(req.url).searchParams;
  const old = params.has("id") ? owned(req, account.id) : null;
  if (params.has("id") && !old?.relative) return missing();
  if (old && (old.mime !== mime || old.size > size))
    return json({ error: "This recording has changed." }, 409);
  const id = old?.id || random();
  const now = Date.now();
  const date = new Date(now).toISOString().slice(0, 19).replaceAll(":", "-");
  const extension = name.split(".").pop().toLowerCase();
  const relative =
    old?.relative ||
    path.join(
      "recordings",
      "@" + account.name + "-" + account.id.slice(0, 8),
      "CallSaar-" + date + "-" + id.slice(0, 12) + "." + extension,
    );
  const target = file({ relative });
  const revision = random();
  const temp = target + "." + revision.slice(0, 12) + ".part";
  try {
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await pipeline(
      Readable.fromWeb(req.body),
      createWriteStream(temp, { flags: "wx", mode: 0o600, flush: true }),
    );
    if ((await stat(temp)).size !== size) throw Error("Incomplete upload");
    await rename(temp, target);
    const sql = db();
    sql.exec("BEGIN IMMEDIATE");
    try {
      if (old) {
        sql
          .prepare(
            "UPDATE recordings SET size=?,notes=NULL WHERE id=? AND owner=?",
          )
          .run(size, id, account.id);
      } else {
        sql
          .prepare(
            "INSERT INTO recordings(id,owner,name,mime,size,created) VALUES(?,?,?,?,?,?)",
          )
          .run(id, account.id, name, mime, size, now);
      }
      sql
        .prepare(
          "INSERT OR REPLACE INTO local_audio(id,relative,state,revision) VALUES(?,?,'pending',?)",
        )
        .run(id, relative, revision);
      sql.exec("COMMIT");
    } catch (err) {
      sql.exec("ROLLBACK");
      throw err;
    }
    after(() => transcribe(id, revision, target));
    return json({ id, relative, state: "pending" }, old ? 200 : 201);
  } catch {
    await unlink(temp).catch(() => {});
    return json(
      { error: "Could not save audio. Check disk space and retry." },
      507,
    );
  }
}
export async function PUT(req) {
  const language = new URL(req.url).searchParams.get("language") || "auto";
  if (!["auto", "hi", "en", "hinglish"].includes(language))
    return json({ error: "Unsupported transcript language." }, 400);
  const account = user(req);
  if (!account) return denied();
  const row = owned(req, account.id);
  if (!row?.relative) return missing();
  const revision = random();
  db()
    .prepare("UPDATE local_audio SET state='pending',revision=? WHERE id=?")
    .run(revision, row.id);
  after(() => transcribe(row.id, revision, file(row), language));
  return json({ state: "pending", relative: row.relative });
}
export async function PATCH(req) {
  const account = user(req);
  if (!account) return denied();
  const row = owned(req, account.id);
  if (!row) return missing();
  const n = await req.json().catch(() => null);
  if (
    typeof n?.headline !== "string" ||
    !Array.isArray(n.summary) ||
    n.summary.length !== 3 ||
    !n.summary.every((s) => typeof s === "string") ||
    !Array.isArray(n.actionItems) ||
    !n.actionItems.every((a) =>
      ["task", "owner", "dueDate"].every((k) => typeof a?.[k] === "string"),
    ) ||
    JSON.stringify(n).length > 100000
  )
    return json({ error: "Invalid notes." }, 400);
  db()
    .prepare("UPDATE recordings SET notes=? WHERE owner=? AND id=?")
    .run(
      JSON.stringify({
        manual: n.manual === true,
        headline: n.headline,
        summary: n.summary,
        actionItems: n.actionItems,
      }),
      account.id,
      row.id,
    );
  return json({ saved: true });
}
export async function DELETE(req) {
  const account = user(req);
  if (!account) return denied();
  const row = owned(req, account.id);
  if (!row) return missing();
  await unlink(file(row)).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  db()
    .prepare("DELETE FROM recordings WHERE owner=? AND id=?")
    .run(account.id, row.id);
  return json({ deleted: true });
}
