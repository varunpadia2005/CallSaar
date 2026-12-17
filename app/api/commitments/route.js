import { db, digest, user, denied, json } from "../../../server/store.js";

function tasksFor(row) {
  const seen = new Map();
  return (JSON.parse(row.notes)?.actionItems || [])
    .filter((a) => a.task.trim())
    .map(({ task, owner, dueDate }) => {
      const identity = JSON.stringify([task, owner, dueDate]);
      const n = seen.get(identity) || 0;
      seen.set(identity, n + 1);
      return { task, owner, dueDate, key: digest(identity + n) };
    });
}
export function GET(req) {
  const account = user(req);
  if (!account) return denied();
  const status = db().prepare(
    "SELECT completed,deadline FROM commitments WHERE recording=? AND taskKey=?",
  );
  const calls = db()
    .prepare(
      "SELECT r.id,name,created,size,notes,relative,state,transcript FROM recordings r LEFT JOIN local_audio a ON r.id=a.id WHERE owner=? AND notes IS NOT NULL ORDER BY created DESC",
    )
    .all(account.id);
  return json({
    calls: calls
      .map((row) => ({
        ...row,
        notes: JSON.parse(row.notes),
        tasks: tasksFor(row).map((t) => ({
          ...t,
          ...status.get(row.id, t.key),
        })),
      }))
      .filter((r) => r.tasks.length),
  });
}
export async function PATCH(req) {
  const account = user(req);
  if (!account) return denied();
  const { id, key, deadline, completed } =
    (await req.json().catch(() => null)) || {};
  if (
    typeof id !== "string" ||
    typeof completed !== "boolean" ||
    typeof deadline !== "string" ||
    (deadline &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) ||
        !Number.isFinite(Date.parse(deadline)) ||
        new Date(deadline).toISOString().slice(0, 10) !== deadline))
  )
    return json({ error: "Check the reminder date." }, 400);
  const row = db()
    .prepare("SELECT notes FROM recordings WHERE owner=? AND id=?")
    .get(account.id, id);
  if (!row || !tasksFor(row).some((t) => t.key === key))
    return json({ error: "Task changed. Reopen Commitments." }, 404);
  db()
    .prepare("INSERT OR REPLACE INTO commitments VALUES(?,?,?,?)")
    .run(id, key, Number(completed), deadline);
  return json({ saved: true });
}
