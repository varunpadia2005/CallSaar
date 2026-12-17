import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import {
  db,
  random,
  digest,
  json,
  token,
  user,
  localRequest,
  denied,
} from "../../../server/store.js";
const derive = promisify(scrypt);
const lifetime = 30 * 86400;
function session(req, profile, secret) {
  const res = json({ user: profile });
  const secure =
    req.url.startsWith("https:") ||
    req.headers.get("x-forwarded-proto") === "https";
  res.headers.set(
    "Set-Cookie",
    "callsaar=" +
      secret +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      (secret ? lifetime : 0) +
      (secure ? "; Secure" : ""),
  );
  return res;
}
export function GET(req) {
  return json({ user: user(req) || null });
}
export function PUT(req) {
  const account = user(req);
  if (!account) return denied();
  db()
    .prepare("INSERT OR REPLACE INTO desktop_link(slot,session) VALUES(1,?)")
    .run(token(req));
  return json({ linked: true });
}
export function DELETE(req) {
  if (!localRequest(req)) return denied();
  db().prepare("DELETE FROM sessions WHERE token=?").run(token(req));
  return session(req, null, "");
}
export async function POST(req) {
  if (!localRequest(req)) return denied();
  if (Number(req.headers.get("content-length")) > 4096)
    return json({ error: "Invalid request." }, 400);
  const input = await req.json().catch(() => null);
  const name =
    typeof input?.name === "string" ? input.name.trim().toLowerCase() : "";
  if (!/^[a-z0-9._-]{3,40}$/.test(name))
    return json(
      { error: "Use 3–40 letters, numbers, dots, hyphens or underscores." },
      400,
    );
  const password = input.password;
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 256
  )
    return json({ error: "Use a password with 12–256 characters." }, 400);
  const now = Date.now();
  const sql = db();
  sql.prepare("DELETE FROM attempts WHERE since<?").run(now - 600000);
  const { count } = sql
    .prepare(
      "INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET count=count+1 RETURNING count",
    )
    .get(name, now);
  if (count > 10)
    return json({ error: "Too many attempts. Try again in 10 minutes." }, 429);
  const existing = sql.prepare("SELECT * FROM users WHERE name=?").get(name);
  const salt = existing?.salt || random();
  const hash = await derive(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
  const id = existing?.id || random();
  if (input.register === true) {
    if (
      existing ||
      !sql
        .prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?)")
        .run(id, name, salt, hash.toString("hex")).changes
    )
      return json(
        { error: "That username is taken. Try another or sign in." },
        409,
      );
  } else if (
    !existing ||
    !timingSafeEqual(hash, Buffer.from(existing.hash, "hex"))
  ) {
    return json({ error: "Incorrect username or password." }, 401);
  }
  sql.prepare("DELETE FROM attempts WHERE name=?").run(name);
  sql
    .prepare("DELETE FROM sessions WHERE token=? OR expires<=?")
    .run(token(req), now);
  const secret = random();
  sql
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(digest(secret), id, now + lifetime * 1000);
  return session(req, { id, name }, secret);
}
