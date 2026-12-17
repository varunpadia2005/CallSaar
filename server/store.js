import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

export const folder = path.resolve(
  process.env.CALLSAAR_DATA_DIR || ".callsaar",
);
let database;
export function db() {
  if (database) return database;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  database = new DatabaseSync(path.join(folder, "library.sqlite"));
  database.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS desktop_link(slot INTEGER PRIMARY KEY CHECK(slot=1),session TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS attempts(name TEXT PRIMARY KEY, since INTEGER,count INTEGER);
 CREATE TABLE IF NOT EXISTS recordings(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,created INTEGER NOT NULL,notes TEXT);
 CREATE TABLE IF NOT EXISTS local_audio(id TEXT PRIMARY KEY REFERENCES recordings(id) ON DELETE CASCADE,relative TEXT NOT NULL,state TEXT NOT NULL,transcript TEXT,revision TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS timelines(id TEXT PRIMARY KEY REFERENCES local_audio(id) ON DELETE CASCADE,revision TEXT NOT NULL,segments TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS commitments(recording TEXT REFERENCES recordings(id) ON DELETE CASCADE, taskKey TEXT, completed INTEGER NOT NULL, deadline TEXT NOT NULL, PRIMARY KEY(recording,taskKey));
 CREATE INDEX IF NOT EXISTS history ON recordings(owner,created DESC);
 `);
  return database;
}
export const random = () => randomBytes(32).toString("hex");
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export const denied = () =>
  json({ error: "Sign in again to access this account." }, 401);
export function localRequest(req) {
  const origin = req.headers.get("origin");
  return (
    !!origin &&
    URL.canParse(origin) &&
    new URL(origin).host === req.headers.get("host") &&
    req.headers.get("x-callsaar") === "1"
  );
}
export function token(req) {
  return digest(
    req.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)callsaar=([a-f0-9]{64})(?:;|$)/)?.[1] || "",
  );
}
export function user(req) {
  const row = db()
    .prepare(
      "SELECT id,name FROM users JOIN sessions ON users.id=sessions.owner WHERE token=? AND expires>?",
    )
    .get(token(req), Date.now());
  if (req.headers.has("x-owner") && req.headers.get("x-owner") !== row?.id)
    return null;
  if (
    req.method !== "GET" &&
    (!localRequest(req) || req.headers.get("x-owner") !== row?.id)
  )
    return null;
  return row;
}
