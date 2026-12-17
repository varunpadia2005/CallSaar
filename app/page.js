"use client";
import { useState, useRef, useEffect } from "react";
import {
  AudioLines,
  LibraryBig,
  UserRound,
  CircleHelp,
  ShieldCheck,
  Mic,
  FileText,
  Copy,
  PhoneCall,
  MonitorUp,
  Upload,
  Headphones,
  ArrowRight,
  LockKeyhole,
  X,
  Download,
  Sparkles,
  Check,
  Pencil,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import Recorder from "./recorder";
import { Gate, request } from "./login";
import {
  Library,
  audioUrl,
  Transcript,
  useDesktopRecording,
  WindowsLink,
} from "./library";
import { connect, send } from "./extension";
import FollowUp from "./follow-up";
import { Wave, Paper } from "./art";
import { capture } from "./capture";
import { sample, audioType, limit } from "./audio";

function Levels({ session }) {
  const [levels, setLevels] = useState([0, 0]);

  useEffect(() => {
    const id = setInterval(() => {
      setLevels(session.meters.map((read) => read()));
    }, 80);
    return () => clearInterval(id);
  }, [session]);
  return (
    <div className="levels">
      <h3>Not recording yet</h3>
      <p>
        Speak and check for movement on both meters. Choose Start recording when
        you’re ready.
      </p>
      {["Your mic", session.desktop ? "Windows audio" : "Tab audio"].map(
        (label, i) => (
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
        ),
      )}
    </div>
  );
}

function Notes({ notes, setNotes, editing, setEditing, saving }) {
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
            : notes.manual
              ? "Your notes"
              : "AI-generated · Review before sharing"}
        </small>
        <button
          className="link"
          disabled={saving}
          onClick={() => setEditing(!editing)}
        >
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
        {summary.map((line, i) =>
          !editing && !line.trim() ? null : (
            <li key={i}>
              {editing
                ? field(line, "Point " + (i + 1), (s) =>
                    setNotes({ ...notes, summary: summary.with(i, s) }),
                  )
                : line}
            </li>
          ),
        )}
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
      {!editing && <FollowUp notes={notes} />}
    </div>
  );
}

export default function Home() {
  return (
    <Gate>
      {(profile, logout) => (
        <Workspace key={profile.id} profile={profile} logout={logout} />
      )}
    </Gate>
  );
}
function Workspace({ profile, logout }) {
  const [recordId, setRecordId] = useState(""),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState("");
  const [details, setDetails] = useState(null);
  const checkpoint = useRef({ pending: Promise.resolve() });
  function persistAudio(file) {
    const job = checkpoint.current;
    setSaving(true);
    setSaveError("");
    job.pending = job.pending
      .then(async () => {
        if (!file) throw Error("No audio available yet. Resume and try again.");
        const url =
          "/api/recordings?name=" +
          encodeURIComponent(file.name) +
          (job.id ? "&id=" + job.id : "");
        const result = await request(url, "POST", file, profile.id);
        job.id = result.id;
        setRecordId(result.id);
        setDetails(result);
        setSaveError("");
      })
      .catch((e) => setSaveError(e.message));
    const pending = job.pending;
    pending.then(() => {
      if (job.pending === pending) setSaving(false);
    });
    return pending;
  }
  async function save(file, content, id) {
    setSaving(true);
    setSaveError("");
    try {
      if (!id || (saveError && !clip.id && !content)) {
        await persistAudio(file);
        id = checkpoint.current.id;
        if (!id) return;
      }
      if (content)
        await request(
          audioUrl(id),
          "PATCH",
          JSON.stringify(content),
          profile.id,
        );
    } catch (e) {
      setSaveError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function restore(row) {
    dialog.current.close();
    reset();
    setRecordId(row.id);
    setDetails(row);
    setClip(row);
    setNotes(row.notes);
    setStage(row.notes ? "Complete" : "Review");
  }
  function editNotes(value) {
    setEditing(value);
    if (!value && !demo) save(clip, notes, recordId);
  }
  const [stage, setStage] = useState("Ready"),
    [error, setError] = useState(""),
    [clip, setClip] = useState(null),
    [url, setUrl] = useState("");
  const [notes, setNotes] = useState(null),
    [editing, setEditing] = useState(false),
    [copy, setCopy] = useState("Copy notes");
  const [drag, setDrag] = useState(false),
    [modal, setModal] = useState("");
  const [installed, setInstalled] = useState(false);
  const [paired, setPaired] = useState(false);
  const [rate, setSpeed] = useState(1);
  const [desktop, setDesktop] = useState(false);
  const [checkFirst, setCheckFirst] = useState(false);
  const [waitingMic, setWaitingMic] = useState(false);
  const auto = useRef(null);
  const dialog = useRef(),
    input = useRef(),
    current = useRef(),
    player = useRef();
  const demo = clip === "sample",
    ready = stage === "Ready",
    paused = stage === "Paused",
    recording = stage === "Recording" || paused,
    busy = stage === "Generating";
  const [latest, setLatest, win] = useDesktopRecording(
    profile,
    ready || modal === "My recordings",
  );
  const [launch, setLaunch] = useState("");
  const liveWindows = ready && win?.recording;
  useEffect(() => {
    if (win || launch !== "opening") return;
    const timer = setTimeout(
      () =>
        setLaunch(
          "Windows recorder did not respond. Try Record Windows Audio.cmd.",
        ),
      9000,
    );
    return () => clearTimeout(timer);
  }, [launch, win]);
  useEffect(() => {
    if (win && launch) setLaunch("");
  }, [win, launch]);
  async function openWindows() {
    if (win) return;
    setLaunch("opening");
    try {
      await request("/api/windows", "POST", undefined, profile.id);
    } catch (e) {
      setLaunch(e.message);
    }
  }
  useEffect(
    () => () => {
      current.current?.close();
      if (auto.current) {
        clearInterval(auto.current.check);
        clearTimeout(auto.current.timeout);
        send("cancel");
      }
    },
    [],
  );
  useEffect(() => {
    if (!saving && !saveError && !editing && !recording) return;
    function warn(event) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving, saveError, editing, recording]);
  useEffect(() => {
    setSpeed(1);
    if (!clip) return;
    if (clip.id) {
      setUrl(audioUrl(clip.id));
      return;
    }
    const src = demo ? "/sample.wav" : URL.createObjectURL(clip);
    setUrl(src);
    return () => {
      if (!demo) URL.revokeObjectURL(src);
    };
  }, [clip, demo]);
  function disconnect() {
    if (!auto.current) return;
    clearTimeout(auto.current.timeout);
    clearInterval(auto.current.check);
    auto.current = null;
    setPaired(false);
    send("cancel");
    history.replaceState(null, "", location.pathname);
  }
  function endAuto() {
    if (!auto.current) return;
    const session = current.current;
    disconnect();
    if (session?.stop) session.stop();
    else {
      reset();
      setError(
        "Automatic recording canceled or meeting ended before recording began.",
      );
    }
  }
  useEffect(
    () =>
      connect({
        installed: () => setInstalled(true),
        paired(live) {
          auto.current = { live };
          setPaired(true);
          setStage(live ? "Detected" : "Paired");
        },
        change(live) {
          const a = auto.current;
          if (!a) return;
          a.live = live;
          if (live && !a.requested) setStage("Detected");
          if (!live) return endAuto();
          if (a.prepared && !current.current?.stop) start();
        },
        capture(streamId) {
          if (!auto.current?.requested) return;
          if (!streamId) {
            reset();
            setError(
              "Could not access the meeting. Click the CallSaar icon on the meeting tab again.",
            );
            return;
          }
          share(streamId);
        },
        checked(live) {
          const a = auto.current;
          if (!a?.requested) return;
          a.lastCheck = Date.now();
          if (typeof live !== "boolean" || (a.live && !live)) return endAuto();
          a.live = live;
          if (live && a.prepared && !current.current?.stop) start();
        },
        ended: endAuto,
      }),
    [],
  );
  function arm() {
    const a = auto.current;
    if (!a) return;
    a.requested = true;
    a.lastCheck = Date.now();
    a.check = setInterval(() => {
      if (Date.now() - a.lastCheck > 20000) {
        endAuto();
        return;
      }
      send("probe");
    }, 5000);
    setStage("Connecting");
    a.timeout = setTimeout(
      () => {
        if (auto.current === a && !current.current?.stop) {
          reset();
          setError("Arming expired. Reopen CallSaar from the meeting tab.");
        }
      },
      10 * 60 * 1000,
    );
    send("capture");
  }
  const libraryBlocked =
    saving || editing || busy || !!saveError || (!ready && !clip);
  useEffect(() => {
    function shortcut(e) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !libraryBlocked &&
        !dialog.current.open
      ) {
        e.preventDefault();
        show("My recordings");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [libraryBlocked]);
  function show(title) {
    setModal(title);
    dialog.current.showModal();
  }
  function reset() {
    disconnect();
    current.current?.close();
    current.current = null;
    setStage("Ready");
    setError("");
    checkpoint.current = { pending: Promise.resolve() };
    setDetails(null);
    setRecordId("");
    setSaveError("");
    setClip(null);
    setUrl("");
    setNotes(null);
    setEditing(false);
    setCopy("Copy notes");
  }
  function review(file, broken = false) {
    disconnect();
    if (!file) return;
    if (file !== "sample" && (!audioType(file) || !file.size))
      return setError(
        "Choose a non-empty MP3, WAV, M4A, OGG, AAC, FLAC or WebM audio file.",
      );
    setError(
      broken ? "Recording interrupted. Check the audio before generating." : "",
    );
    if (file !== "sample") persistAudio(file);
    setClip(file);
    setStage("Review");
    if (file === "sample") {
      setNotes({ ...sample, demo: true });
      setStage("Sample");
    }
  }
  async function share(streamId) {
    dialog.current.close();
    setError("");
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
      return setError(
        "Use desktop Chrome on HTTPS or localhost, or upload audio.",
      );
    setWaitingMic(false);
    const session = { waitForMic: () => setWaitingMic(true) };
    current.current = session;
    setStage("Connecting");
    try {
      await capture(
        session,
        () => {
          if (session.stop) session.stop();
          else {
            disconnect();
            session.close();
            setStage("Share again");
            setError("Sharing ended before recording started.");
          }
        },
        streamId,
        !streamId && desktop,
      );
      if (session.closed) return;
      if (streamId && auto.current) {
        auto.current.prepared = true;
        if (auto.current.live) start();
        else setStage("Armed");
      } else if (checkFirst) setStage("Audio check");
      else start();
    } catch (e) {
      if (session.closed || current.current !== session) return;
      disconnect();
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
      current.current.start(
        review,
        () => {
          reset();
          setError("No audio was recorded. Check both sources and try again.");
        },
        persistAudio,
      );
      setStage("Recording");
      if (auto.current) {
        clearTimeout(auto.current.timeout);
        send("recording");
      }
    } catch {
      reset();
      setError(
        "Could not start recording. Try desktop Chrome or upload audio.",
      );
    }
  }
  function togglePause() {
    if (paused) {
      current.current.resume();
      setStage("Recording");
    } else {
      setSaving(true);
      current.current.pause();
      setStage("Paused");
    }
    if (auto.current) send(paused ? "recording" : "paused");
  }
  async function generate() {
    player.current?.pause();
    setStage("Generating");
    setError("");
    try {
      const form = new FormData();
      if (clip.id) {
        const response = await fetch(audioUrl(clip.id));
        if (!response.ok) throw Error();
        form.append("audio", await response.blob(), clip.name);
      } else form.append("audio", clip);
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "x-owner": profile.id, "x-callsaar": "1" },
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
      save(clip, body, recordId);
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
      ...summary.filter((s) => s.trim()).map((s) => "• " + s),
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
            <button
              className="auto-link"
              onClick={() => show("Call detection")}
            >
              <AudioLines />
              {installed ? "Detection on" : "Auto-detect"}
            </button>
            <button
              disabled={libraryBlocked}
              title="Search calls (Ctrl+K)"
              onClick={() => show("My recordings")}
            >
              <LibraryBig />
              Library
            </button>
            <button onClick={() => show("How it works")}>
              <CircleHelp />
              How it works
            </button>
            <button onClick={() => show("Account")}>
              <UserRound />
              Account
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        {recording ? (
          <>
            <Recorder
              session={current.current}
              {...{ paired, paused, saving, saveError, details, togglePause }}
            />
            {recordId && paused && !saving && (
              <div className="rec-transcript">
                <Transcript id={recordId} profile={profile} initial={details} />
              </div>
            )}
          </>
        ) : (
          <>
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
                Turn a conversation into three English bullets and clear next
                steps.
              </p>
            </div>
            <div className="grid md:grid-cols-2 gap-6 items-start">
              <section
                className={drag ? "drag" : ""}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (ready && !liveWindows) setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  if (ready && !liveWindows) review(e.dataTransfer.files[0]);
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
                    className={
                      "status " +
                      (paused
                        ? "on-hold"
                        : recording || liveWindows
                          ? "live"
                          : "")
                    }
                    aria-live="polite"
                  >
                    <i />
                    {liveWindows
                      ? "Recording " +
                        [Math.floor(win.seconds / 60), win.seconds % 60]
                          .map((n) => String(n).padStart(2, "0"))
                          .join(":")
                      : stage}
                  </small>
                </div>
                {ready ? (
                  <>
                    <Wave
                      active={liveWindows}
                      history={liveWindows ? win.history : null}
                    />
                    {liveWindows ? (
                      <div className="native-live">
                        <h3>Windows recorder</h3>
                        {["Windows audio", "Microphone"].map((name, i) => (
                          <div key={name}>
                            <span>{name}</span>
                            <meter
                              aria-label={name}
                              value={Math.min(1, 1.5 * Math.sqrt(win.peaks[i]))}
                            />
                            <b>{win.peaks[i] > 0.002 ? "Signal" : "Quiet"}</b>
                          </div>
                        ))}
                        <p className="hint">
                          Use Stop and save in the Windows recorder to finish.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="buttons sources">
                          <button
                            className="primary"
                            onClick={openWindows}
                            disabled={launch === "opening" || !!win}
                          >
                            <PhoneCall /> WhatsApp Desktop
                          </button>
                          <button
                            className="secondary"
                            onClick={() => {
                              setDesktop(false);
                              show("Before recording");
                            }}
                          >
                            <MonitorUp /> Website tab
                          </button>
                        </div>
                        {(win || launch) && (
                          <div className="source-help" role="status">
                            {win ? (
                              "Switch to CallSaar · Windows audio with Alt+Tab. Choose the speakers or headphones WhatsApp uses, then press Everyone agrees · Record. All sound on that device and your mic will be recorded."
                            ) : launch === "opening" ? (
                              "Opening Windows recorder..."
                            ) : (
                              <>
                                {launch}
                                <button
                                  className="link mx-auto mt-2"
                                  onClick={() => {
                                    setDesktop(true);
                                    show("Before recording");
                                  }}
                                >
                                  Try browser system audio
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        <button
                          className="link mx-auto mt-4"
                          onClick={() => input.current.click()}
                        >
                          <Upload /> Upload audio
                        </button>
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
                              <small className="block">
                                Hinglish conversation
                              </small>
                            </div>
                            <ArrowRight className="ml-auto" />
                          </button>
                        </div>
                      </>
                    )}
                  </>
                ) : clip ? (
                  <div className="review">
                    <h3>{demo ? "Hinglish sample" : clip.name}</h3>
                    {demo && (
                      <p>Synthetic conversation with prepared English notes.</p>
                    )}
                    <audio
                      controls
                      ref={player}
                      src={url || undefined}
                      onLoadedMetadata={(e) => {
                        if (clip.hit)
                          e.currentTarget.currentTime = clip.hit.start;
                      }}
                    />
                    <div className="speeds" key={url}>
                      Playback
                      {[1, 1.25, 1.5, 2, 3].map((speed) => (
                        <button
                          key={speed}
                          onClick={() => {
                            player.current.playbackRate = speed;
                            setSpeed(speed);
                          }}
                          aria-pressed={speed === rate}
                        >
                          {speed}x
                        </button>
                      ))}
                    </div>
                    <a
                      href={url}
                      download={demo ? "sample.wav" : clip.name}
                      className="link"
                    >
                      <Download />
                      Download audio
                    </a>
                    {!demo && (
                      <div className="save-status" role="status">
                        {saving ? (
                          "Saving to library…"
                        ) : saveError ? (
                          <>
                            <span className="error">{saveError}</span>
                            <button
                              className="link"
                              onClick={() => save(clip, notes, recordId)}
                            >
                              Retry save
                            </button>
                          </>
                        ) : (
                          "Saved on this computer"
                        )}
                      </div>
                    )}
                    {details?.relative && (
                      <small className="disk-path">
                        Data folder / {details.relative}
                      </small>
                    )}
                    {clip.size > limit ? (
                      <p>
                        Audio over 14 MB is available for playback and download.
                        Trim a copy to generate notes.
                      </p>
                    ) : (
                      !notes && (
                        <p>
                          Generating notes sends this audio to Google Gemini.
                          Make sure everyone has agreed.
                        </p>
                      )
                    )}
                    {!notes && recordId && (
                      <button
                        className="link mx-auto mt-4"
                        disabled={busy || saving || !!saveError}
                        onClick={() => {
                          setError("");
                          setNotes({
                            manual: true,
                            headline: clip.name,
                            summary: ["", "", ""],
                            actionItems: [],
                          });
                          setStage("Complete");
                          setEditing(true);
                        }}
                      >
                        <Pencil /> Write notes locally
                      </button>
                    )}
                    <div className="buttons">
                      {!notes && (
                        <button
                          className="primary"
                          disabled={
                            busy || saving || !!saveError || clip.size > limit
                          }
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
                        disabled={busy || saving || editing}
                        onClick={() =>
                          saveError ? show("Start over?") : reset()
                        }
                      >
                        {notes
                          ? "Start over"
                          : recordId
                            ? "Close recording"
                            : "Discard"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="review">
                    {stage === "Share again" && <h3>Recording didn’t start</h3>}
                    {(stage === "Detected" || stage === "Paired") && (
                      <>
                        <h3>Record this meeting automatically?</h3>
                        <p>
                          With everyone’s permission, arm the selected tab and
                          microphone for up to 10 minutes. Recording starts when
                          the call connects, or immediately if already
                          connected.
                        </p>
                        <p>
                          Your mic is recorded even if muted in the meeting. Use
                          headphones and check that recording stops at hang-up.
                        </p>
                        <button className="primary" onClick={arm}>
                          Everyone agrees · Arm this call
                        </button>
                      </>
                    )}
                    {stage === "Armed" && (
                      <h3>Waiting for the call to connect…</h3>
                    )}
                    {(stage === "Armed" || stage === "Audio check") && (
                      <Levels session={current.current} />
                    )}
                    {stage === "Connecting" && (
                      <div role="status">
                        <LoaderCircle className="mx-auto animate-spin text-teal-600" />
                        <h3 className="mt-3">
                          {waitingMic
                            ? "Audio connected · Waiting for mic"
                            : paired
                              ? "Connecting meeting…"
                              : desktop
                                ? "Choose Entire Screen"
                                : "Choose the call tab"}
                        </h3>
                        <p>
                          {waitingMic
                            ? "Allow microphone access to continue."
                            : desktop
                              ? "Enable Share system audio and choose Share."
                              : "Enable Share tab audio and choose Share."}{" "}
                          Recording hasn’t started yet.
                        </p>
                      </div>
                    )}
                    {(stage === "Audio check" || stage === "Armed") && (
                      <button className="primary" onClick={start}>
                        Start recording
                      </button>
                    )}
                    {stage === "Share again" && (
                      <button className="primary" onClick={() => share()}>
                        {desktop
                          ? "Share again with system audio"
                          : "Share again with tab audio"}
                      </button>
                    )}
                    <button className="secondary mt-3" onClick={reset}>
                      Cancel
                    </button>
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
                {recordId && clip && !saving && (
                  <Transcript
                    key={recordId + stage}
                    player={player}
                    id={recordId}
                    profile={profile}
                    initial={details}
                  />
                )}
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
                  <Notes
                    {...{
                      notes,
                      setNotes,
                      editing,
                      setEditing: editNotes,
                      saving,
                    }}
                  />
                ) : recordId && clip ? null : ready && latest ? (
                  <div className="desktop-latest">
                    <h3>Latest Windows recording</h3>
                    <small>
                      {new Date(latest.created).toLocaleString()} ·{" "}
                      {(latest.size / 1048576).toFixed(2)} MB
                    </small>
                    <Transcript
                      key={latest.id + latest.state}
                      id={latest.id}
                      profile={profile}
                      initial={latest}
                    />
                    <button
                      className="secondary mt-4"
                      onClick={() => restore(latest)}
                    >
                      Open recording <ArrowRight />
                    </button>
                  </div>
                ) : (
                  <div className="empty">
                    <Paper />
                    <h3>Your notes will appear here</h3>
                    <p>
                      Record a call, upload audio, or try the sample to see a
                      summary and action items.
                    </p>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
        <footer>
          <LockKeyhole />
          Audio saves to local disk. Short transcripts stay in your library.
        </footer>
      </main>
      <dialog
        className={modal === "My recordings" ? "wide" : ""}
        ref={dialog}
        aria-labelledby="title"
        onClose={() => setModal("")}
      >
        <div className="bar">
          <h2 id="title">{modal}</h2>
          <button aria-label="Close" onClick={() => dialog.current.close()}>
            <X />
          </button>
        </div>
        {modal === "My recordings" ? (
          <Library
            profile={profile}
            desktopVersion={(latest?.id || "") + (latest?.state || "")}
            open={restore}
            removed={(id) => {
              if (id === latest?.id) setLatest(null);
              if (id === recordId) reset();
            }}
          />
        ) : modal === "Account" ? (
          <>
            <p>
              Signed in as <b>@{profile.name}</b>
            </p>
            <WindowsLink profile={profile} />
            <button className="link" onClick={() => setModal("Privacy")}>
              <ShieldCheck />
              Privacy and storage
            </button>
            <button
              className="secondary mt-5"
              disabled={
                saving || busy || editing || !!saveError || (!ready && !clip)
              }
              onClick={async () => {
                try {
                  await logout();
                } catch {
                  setError("Sign out failed. Please retry.");
                  dialog.current.close();
                }
              }}
            >
              Sign out
            </button>
          </>
        ) : modal === "Call detection" ? (
          <>
            <p>
              {installed
                ? "The CallSaar extension is connected."
                : "Install the CallSaar Chrome extension to detect calls in other tabs."}
            </p>
            {!installed && (
              <p>
                In desktop Chrome, open <b>chrome://extensions</b>, enable
                Developer mode, choose <b>Load unpacked</b> and select{" "}
                <b>D:\CallSaar\extension</b>. Pin CallSaar and reload your
                meeting tabs and this page.
              </p>
            )}
            <p>
              WhatsApp Web, Google Meet, Teams and Zoom show a prompt when
              meeting controls appear. For other HTTPS meetings, click the
              extension to check for compatible controls.
            </p>
            <p>
              Click CallSaar in the meeting tab’s toolbar or press{" "}
              <b>Alt + Shift + S</b>. Confirm consent to arm that tab. Check the
              recording indicator and stop manually if detection misses a
              change.
            </p>
            <p>
              Detection runs locally. Keep this app running at 127.0.0.1:3000.
            </p>
          </>
        ) : modal === "Before recording" ? (
          <>
            <p>
              Get everyone’s permission to record. Your microphone is captured
              even if you mute yourself in the meeting.
            </p>
            <ol className="share-steps">
              <li>
                {desktop ? (
                  <>
                    Choose <b>Entire Screen</b> and select your screen. All
                    Windows playback, including notifications, may be captured.
                    No video is saved.
                  </>
                ) : (
                  <>
                    Choose <b>Chrome Tab</b> and select the tab where you hear
                    the call.
                  </>
                )}
              </li>
              <li>
                Turn on{" "}
                <b>{desktop ? "Share system audio" : "Share tab audio"}</b> and
                click <b>Share</b>.
              </li>
              <li>
                Allow microphone access.{" "}
                {checkFirst
                  ? "Check your meters and click Start recording."
                  : "Recording starts automatically."}
              </li>
            </ol>
            <label className="precheck">
              <input
                type="checkbox"
                checked={checkFirst}
                onChange={(e) => setCheckFirst(e.target.checked)}
              />
              Check audio before starting
            </label>
            <button className="primary" onClick={() => share()}>
              Everyone agrees · {checkFirst ? "Check audio" : "Share & record"}
            </button>
          </>
        ) : modal === "Privacy" ? (
          <p>
            Audio saves on pause, stop or upload in the local server data folder
            (by default, .callsaar inside the project). CallSaar transcribes the
            full recording locally. Transcripts and notes stay in your account
            until you delete them from your library. The sample stays in your
            browser. Only Generate notes or Retry sends audio to Google Gemini.
            There are no daily or monthly recording limits. Storage depends on
            available disk space.
          </p>
        ) : modal === "Start over?" ? (
          <>
            <p>
              Your changes were not saved. Download the audio or copy your notes
              before closing.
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
              1. Choose WhatsApp Desktop for the Windows app or Website tab for
              WhatsApp Web and other browser calls. Get everyone’s permission
              before recording.
            </p>
            <p>
              2. Review saved audio in Library. Generate English notes for clips
              up to 14 MB.
            </p>
            <p>
              3. Check names and dates, edit the notes and copy your follow-up.
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
