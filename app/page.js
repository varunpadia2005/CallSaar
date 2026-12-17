"use client";
import { useState, useRef, useEffect } from "react";
import {
  AudioLines,
  CircleHelp,
  ShieldCheck,
  Mic,
  FileText,
  Copy,
  MonitorUp,
  Upload,
  Headphones,
  ArrowRight,
  LockKeyhole,
  X,
  Download,
  Square,
  Sparkles,
  Check,
  Pencil,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { Wave, Paper } from "./art";
import { capture } from "./capture";
import { sample, audioType, limit } from "./audio";

function Levels({ session, recording }) {
  const [levels, setLevels] = useState([0, 0]);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      setLevels(session.meters.map((read) => read()));
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 80);
    return () => clearInterval(id);
  }, [session, recording]);
  return (
    <div className="levels">
      {recording ? (
        <strong className="timer">
          <i />
          {[Math.floor(elapsed / 60), elapsed % 60]
            .map((n) => String(n).padStart(2, "0"))
            .join(":")}
        </strong>
      ) : (
        <>
          <h3>Check both audio sources</h3>
          <p>
            Speak and play sound in the tab. Look for movement on both meters.
          </p>
        </>
      )}
      {["Your mic", "Tab audio"].map((label, i) => (
        <label key={label}>
          {label}
          <span
            role="meter"
            aria-label={label}
            aria-valuenow={Math.round(levels[i] * 100)}
          >
            <b style={{ width: levels[i] * 100 + "%" }} />
          </span>
        </label>
      ))}
    </div>
  );
}

function Notes({ notes, setNotes, editing, setEditing }) {
  function field(value, label, change) {
    return (
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    );
  }
  const { headline, summary, actionItems } = notes;
  const actions = (items) => setNotes({ ...notes, actionItems: items });
  return (
    <div className="results">
      <div className="flex items-center justify-between gap-2">
        <small>
          {notes.demo
            ? "Hinglish sample · Prepared notes"
            : "AI-generated · Review before sharing"}
        </small>
        <button className="link" onClick={() => setEditing(!editing)}>
          {editing ? (
            <>
              <Check />
              Done
            </>
          ) : (
            <>
              <Pencil />
              Edit
            </>
          )}
        </button>
      </div>
      <h3>
        {editing
          ? field(headline, "Headline", (headline) =>
              setNotes({ ...notes, headline }),
            )
          : headline}
      </h3>
      <h4>Summary</h4>
      <ul>
        {summary.map((line, i) => (
          <li key={i}>
            {editing
              ? field(line, "Point " + (i + 1), (s) =>
                  setNotes({ ...notes, summary: summary.with(i, s) }),
                )
              : line}
          </li>
        ))}
      </ul>
      <h4>Action items</h4>
      {!actionItems.length && <p>No next steps were stated.</p>}
      {actionItems.map((a, i) => (
        <div className="task" key={i}>
          {editing ? (
            <div className="grid grid-cols-2 gap-2 flex-1">
              {["task", "owner", "dueDate"].map((key, j) => (
                <div className={j === 0 ? "col-span-2" : ""} key={key}>
                  {field(a[key], ["Task", "Owner", "Due date"][j], (v) =>
                    actions(actionItems.with(i, { ...a, [key]: v })),
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              <Check className="mt-1 text-teal-600" />
              <div>
                {a.task}
                <small className="block">
                  {[a.owner, a.dueDate && "Due " + a.dueDate]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
            </>
          )}
          {editing && (
            <button
              aria-label="Remove task"
              onClick={() => actions(actionItems.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      {editing && (
        <button
          className="link mt-3"
          onClick={() =>
            actions([...actionItems, { task: "", owner: "", dueDate: "" }])
          }
        >
          <Plus />
          Add task
        </button>
      )}
    </div>
  );
}

export default function Home() {
  const [stage, setStage] = useState("Ready"),
    [error, setError] = useState(""),
    [clip, setClip] = useState(null),
    [url, setUrl] = useState("");
  const [notes, setNotes] = useState(null),
    [editing, setEditing] = useState(false),
    [copy, setCopy] = useState("Copy notes");
  const [drag, setDrag] = useState(false),
    [modal, setModal] = useState("");
  const dialog = useRef(),
    input = useRef(),
    current = useRef(),
    player = useRef();
  const demo = clip === "sample",
    ready = stage === "Ready",
    recording = stage === "Recording",
    busy = stage === "Generating";
  useEffect(() => () => current.current?.close(), []);
  useEffect(() => {
    if (!clip) return;
    const src = demo ? "/sample.wav" : URL.createObjectURL(clip);
    setUrl(src);
    return () => {
      if (!demo) URL.revokeObjectURL(src);
    };
  }, [clip, demo]);
  function show(title) {
    setModal(title);
    dialog.current.showModal();
  }
  function reset() {
    current.current?.close();
    current.current = null;
    setStage("Ready");
    setError("");
    setClip(null);
    setUrl("");
    setNotes(null);
    setEditing(false);
    setCopy("Copy notes");
  }
  function review(file, broken = false) {
    if (!file) return;
    if (file !== "sample" && (!audioType(file) || !file.size))
      return setError(
        "Choose a non-empty MP3, WAV, M4A, OGG, AAC, FLAC or WebM audio file.",
      );
    setError(
      broken
        ? "Recording interrupted. Check the audio before generating."
        : file.size > limit
          ? "Audio exceeds 14 MB. Download and trim it before uploading."
          : "",
    );
    setClip(file);
    setStage("Review");
    if (file === "sample") {
      setNotes({ ...sample, demo: true });
      setStage("Sample");
    }
  }
  async function share() {
    dialog.current.close();
    setError("");
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
      return setError(
        "Use desktop Chrome on HTTPS or localhost, or upload audio.",
      );
    const session = {};
    current.current = session;
    setStage("Connecting");
    try {
      await capture(session, () => {
        if (session.stop) session.stop();
        else {
          session.close();
          setStage("Share again");
          setError("Sharing ended before recording started.");
        }
      });
      if (!session.closed) setStage("Audio check");
    } catch (e) {
      if (session.closed || current.current !== session) return;
      session.close?.();
      setError(
        e.name === "NotAllowedError"
          ? "Tab sharing was canceled or blocked. Allow access to record."
          : e.message,
      );
      setStage("Share again");
    }
  }
  function start() {
    try {
      current.current.start(review, () => {
        reset();
        setError("No audio was recorded. Check both sources and try again.");
      });
      setStage("Recording");
    } catch {
      reset();
      setError(
        "Could not start recording. Try desktop Chrome or upload audio.",
      );
    }
  }
  async function generate() {
    player.current?.pause();
    setStage("Generating");
    setError("");
    try {
      const form = new FormData();
      form.append("audio", clip);
      const res = await fetch("/api/summarize", {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(100000),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error);
        setStage("Retry");
        return;
      }
      setNotes(body);
      setStage("Complete");
    } catch {
      setError("Request failed. Your audio is still here. Please retry.");
      setStage("Retry");
    }
  }
  async function copyNotes() {
    const { headline, summary, actionItems } = notes;
    const message = [
      headline,
      "",
      ...summary.map((s) => "• " + s),
      ...(actionItems.length ? ["", "Next steps"] : []),
      ...actionItems.map(
        (a) =>
          "• " +
          [a.task, a.owner, a.dueDate && "Due " + a.dueDate]
            .filter(Boolean)
            .join(" — "),
      ),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(message);
      setCopy("Copied");
    } catch {
      setCopy("Copy failed");
    }
    setTimeout(() => setCopy("Copy notes"), 2200);
  }
  return (
    <>
      <header>
        <div className="wrap flex justify-between items-center">
          <div className="brand">
            <span>
              <AudioLines />
            </span>
            CallSaar
          </div>
          <nav className="flex items-center">
            <button onClick={() => show("How it works")}>
              <CircleHelp />
              How it works
            </button>
            <button onClick={() => show("Privacy")}>
              <ShieldCheck />
              Privacy
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="hero">
          <h1>
            WhatsApp calls,{" "}
            <span>
              clear notes.
              <svg viewBox="0 0 300 16" aria-hidden="true">
                <path d="M3 13Q126 -5 295 9Q151 3 3 16Z" fill="#4ac7ad" />
              </svg>
            </span>
          </h1>
          <p>
            Turn a conversation into three English bullets and clear next steps.
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-6 items-start">
          <section
            className={drag ? "drag" : ""}
            onDragOver={(e) => {
              e.preventDefault();
              if (ready) setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (ready) review(e.dataTransfer.files[0]);
            }}
          >
            <div className="bar">
              <h2>
                <span>
                  <Mic />
                </span>
                Audio source
              </h2>
              <small
                className={"status " + (recording ? "live" : "")}
                aria-live="polite"
              >
                <i />
                {stage}
              </small>
            </div>
            {ready ? (
              <>
                <Wave />
                <div className="buttons">
                  <button
                    className="primary"
                    onClick={() => show("Before recording")}
                  >
                    <MonitorUp />
                    Record a tab
                  </button>
                  <button
                    className="secondary"
                    onClick={() => input.current.click()}
                  >
                    <Upload />
                    Upload audio
                  </button>
                </div>
                <input
                  type="file"
                  hidden
                  ref={input}
                  accept="audio/*,.webm,.m4a"
                  onChange={(e) => {
                    review(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
                <p className="hint">
                  {drag
                    ? "Drop audio here"
                    : "or drag and drop an audio file here"}
                </p>
                <div className="sample">
                  <button onClick={() => review("sample")}>
                    <span>
                      <Headphones />
                    </span>
                    <div>
                      Try a sample
                      <small className="block">Hinglish conversation</small>
                    </div>
                    <ArrowRight className="ml-auto" />
                  </button>
                </div>
              </>
            ) : clip ? (
              <div className="review">
                <h3>{demo ? "Hinglish sample" : clip.name}</h3>
                {demo && (
                  <p>Synthetic conversation with prepared English notes.</p>
                )}
                <audio controls ref={player} src={url || undefined} />
                <a
                  href={url}
                  download={demo ? "sample.wav" : clip.name}
                  className="link"
                >
                  <Download />
                  Download audio
                </a>
                {!notes && (
                  <p>
                    Generating notes sends this audio to Google Gemini. Make
                    sure everyone has agreed.
                  </p>
                )}
                <div className="buttons">
                  {!notes && (
                    <button
                      className="primary"
                      disabled={busy || clip.size > limit}
                      onClick={generate}
                    >
                      {busy ? (
                        <LoaderCircle className="animate-spin" />
                      ) : (
                        <Sparkles />
                      )}
                      {busy
                        ? "Generating…"
                        : stage === "Retry"
                          ? "Retry"
                          : "Generate notes"}
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      notes && !demo ? show("Start over?") : reset()
                    }
                  >
                    {notes ? "Start over" : "Discard"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="review">
                {(recording || stage === "Audio check") && (
                  <Levels session={current.current} recording={recording} />
                )}
                {stage === "Connecting" && (
                  <p>
                    Choose the WhatsApp tab, share tab audio and allow
                    microphone access.
                  </p>
                )}
                {recording ? (
                  <button
                    className="stop"
                    onClick={() => current.current.stop()}
                  >
                    <Square fill="currentColor" />
                    Stop recording
                  </button>
                ) : (
                  <>
                    {stage === "Audio check" && (
                      <button className="primary" onClick={start}>
                        Start recording
                      </button>
                    )}
                    {stage === "Share again" && (
                      <button className="primary" onClick={share}>
                        Share again with tab audio
                      </button>
                    )}
                    <button className="secondary mt-3" onClick={reset}>
                      Cancel
                    </button>
                  </>
                )}
              </div>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
          <section>
            <div className="bar">
              <h2>
                <span>
                  <FileText />
                </span>
                Call notes
              </h2>
              <button
                className="secondary copy"
                disabled={!notes}
                onClick={copyNotes}
              >
                {copy === "Copied" ? <Check /> : <Copy />}
                {copy}
              </button>
            </div>
            {busy ? (
              <div className="loading" role="status">
                Generating English notes…
                <div className="animate-pulse">
                  <b />
                  <b />
                  <b />
                  <b />
                </div>
              </div>
            ) : notes ? (
              <Notes {...{ notes, setNotes, editing, setEditing }} />
            ) : (
              <div className="empty">
                <Paper />
                <h3>Your notes will appear here</h3>
                <p>
                  Record a tab, upload audio, or try the sample to see a summary
                  and action items.
                </p>
              </div>
            )}
          </section>
        </div>
        <footer>
          <LockKeyhole />
          Audio stays in this tab until you generate notes.
        </footer>
      </main>
      <dialog ref={dialog} aria-labelledby="title">
        <div className="bar">
          <h2 id="title">{modal}</h2>
          <button aria-label="Close" onClick={() => dialog.current.close()}>
            <X />
          </button>
        </div>
        {modal === "Before recording" ? (
          <>
            <p>
              Get everyone’s permission to record and send audio to Gemini. In
              desktop Chrome, select the WhatsApp tab, enable “Share tab audio”
              and allow microphone access.
            </p>
            <p>
              Use headphones to reduce echo. Recording stops at about 14 MB or
              when you stop sharing.
            </p>
            <button className="primary" onClick={share}>
              Everyone agrees · Choose tab
            </button>
          </>
        ) : modal === "Privacy" ? (
          <p>
            Recordings and uploads stay in memory until you generate notes. Then
            CallSaar sends the audio through its server to Google Gemini.
            CallSaar saves no call history. Download your audio before closing
            this tab. The sample runs locally.
          </p>
        ) : modal === "Start over?" ? (
          <>
            <p>
              This clears your audio and edited notes. Download or copy anything
              you want to keep first.
            </p>
            <button
              className="primary"
              onClick={() => {
                dialog.current.close();
                reset();
              }}
            >
              Clear and start over
            </button>
          </>
        ) : (
          <>
            <p>
              1. Record a browser tab with your mic, upload audio up to 14 MB,
              or try the Hinglish sample.
            </p>
            <p>2. Review playback and generate English notes.</p>
            <p>
              3. Check names and dates, edit the notes and copy your follow-up.
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
