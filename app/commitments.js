import { useEffect, useState } from "react";
import { request } from "./login";

function calendar(call, task) {
  const escape = (s) =>
    s.replace(/([\\,;])/g, "\\$1").replace(/[\r\n]+/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CallSaar//EN",
    "BEGIN:VEVENT",
    "UID:" + task.key + "-" + call.id + "@callsaar.local",
    "DTSTAMP:" +
      new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
      "Z",
    "DTSTART:" + task.deadline.replaceAll("-", "") + "T090000",
    "DURATION:PT30M",
    "SUMMARY:" + escape(task.task),
    "DESCRIPTION:" +
      escape([task.owner, call.notes.headline].filter(Boolean).join(" - ")),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:CallSaar reminder",
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  const url = URL.createObjectURL(
    new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "CallSaar.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export default function Commitments({ profile, open }) {
  const [calls, setCalls] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    request("/api/commitments", "GET", undefined, profile.id)
      .then((data) => setCalls(data.calls))
      .catch((e) => setError(e.message));
  }, [profile.id]);
  async function save(call, t, changes) {
    const next = { ...t, ...changes };
    setError("");
    setBusy(true);
    setCalls(
      calls.map((c) =>
        c === call
          ? {
              ...call,
              tasks: call.tasks.map((item) => (item === t ? next : item)),
            }
          : c,
      ),
    );
    try {
      await request(
        "/api/commitments",
        "PATCH",
        JSON.stringify({
          id: call.id,
          key: t.key,
          completed: !!next.completed,
          deadline: next.deadline || "",
        }),
        profile.id,
      );
    } catch (e) {
      setCalls(calls);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const tasks = calls
    ?.flatMap((call) => call.tasks.map((t) => ({ call, t })))
    .sort(
      (a, b) =>
        Number(!!a.t.completed) - Number(!!b.t.completed) ||
        (a.t.deadline || "z").localeCompare(b.t.deadline || "z"),
    );
  const today = new Date().toLocaleDateString("sv-SE");
  return (
    <div>
      {error && <p role="alert">{error}</p>}
      {!tasks && !error && "Loading commitments..."}
      {tasks?.length === 0 && (
        <p>
          Generate notes for a saved call or add an action item when editing
          notes. Your commitments will appear here.
        </p>
      )}
      {!!tasks?.length && (
        <>
          <h3>
            {tasks.filter(({ t }) => !t.completed).length} pending &middot;{" "}
            {tasks.length} total
          </h3>
          <p>
            Confirm a date, then import the calendar file for a 9 AM event with
            a 15-minute reminder.
          </p>
        </>
      )}
      {tasks?.map(({ call, t }) => (
        <div className="promise" key={call.id + t.key}>
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={!!t.completed}
              onChange={(e) => save(call, t, { completed: e.target.checked })}
            />
            {t.completed ? <s>{t.task}</s> : t.task}
          </label>
          <small>
            {[t.owner, t.dueDate].filter(Boolean).join(" / ")}{" "}
            {!t.completed && t.deadline && t.deadline < today && (
              <b className="error">Overdue</b>
            )}
          </small>
          <button className="link" onClick={() => open(call)}>
            {call.notes.headline || call.name} &middot;{" "}
            {new Date(call.created).toLocaleDateString()}
          </button>
          {!t.completed && (
            <div className="flex flex-wrap gap-3 mt-2">
              <input
                aria-label={"Deadline for " + t.task}
                type="date"
                disabled={busy}
                value={t.deadline || ""}
                onChange={(e) => save(call, t, { deadline: e.target.value })}
              />
              {t.deadline && (
                <button className="link" onClick={() => calendar(call, t)}>
                  Add to calendar
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
