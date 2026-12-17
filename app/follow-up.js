import { useState } from "react";
import { MessageCircle } from "lucide-react";

const tones = {
  Professional: [
    "Hello, thank you for your time. Here’s a recap of our call.",
    "Next steps",
    "Please let me know if I missed anything.",
  ],
  Friendly: [
    "Hey! Thanks for chatting 👋 Here’s what we discussed.",
    "Up next",
    "Did I get everything right?",
  ],
  Brief: ["Quick recap", "Next steps", ""],
};

function compose(notes, tone) {
  const [intro, label, closing] = tones[tone];
  const points = notes.summary.filter((text) => text.trim());
  const tasks = notes.actionItems
    .filter((a) => a.task.trim())
    .map(
      (a) =>
        "• " +
        (a.owner.trim() ? a.owner + " — " : "") +
        a.task +
        (a.dueDate.trim() ? " (" + a.dueDate + ")" : ""),
    );
  return [
    intro,
    tone === "Brief"
      ? notes.headline || points[0]
      : points.join(" ") || notes.headline,
    tasks.length ? [label, ...tasks].join("\n") : "",
    closing,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export default function FollowUp({ notes }) {
  const [open, setOpen] = useState(false);
  const [tone, setTone] = useState("Professional");
  const [draft, setDraft] = useState(() => compose(notes, tone));
  const [message, setMessage] = useState("");
  function select(next) {
    if (
      draft !== compose(notes, tone) &&
      !window.confirm("Replace your edits with a new draft?")
    )
      return;
    setDraft(compose(notes, next));
    setTone(next);
    setMessage("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setMessage("Copied. Paste into the chat you choose.");
    } catch {
      setMessage("Select the draft and copy it manually.");
    }
  }
  return (
    <div className="follow">
      <button
        className="secondary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MessageCircle />
        {open ? "Hide draft" : "Draft WhatsApp follow-up"}
      </button>
      {open && (
        <>
          <div className="speeds">
            {Object.keys(tones).map((t) => (
              <button
                key={t}
                aria-pressed={t === tone}
                onClick={() => select(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <textarea
            aria-label="WhatsApp draft"
            className="find"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setMessage("");
            }}
            rows={9}
          />
          <small>
            Review the draft first. Opening WhatsApp shares this text with
            WhatsApp. You choose the chat and send it.
          </small>
          <div className="buttons mt-3">
            <button
              className="secondary"
              disabled={!draft.trim()}
              onClick={copy}
            >
              Copy draft
            </button>
            <button
              className="primary"
              disabled={!draft.trim()}
              onClick={() =>
                window.open(
                  "https://wa.me/?text=" + encodeURIComponent(draft),
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              Open WhatsApp
            </button>
          </div>
          <small role="status">{message}</small>
        </>
      )}
    </div>
  );
}
