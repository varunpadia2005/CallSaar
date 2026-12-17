import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Mic,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  Square,
  TriangleAlert,
} from "lucide-react";
import { send } from "./extension";

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
function meterStatus(track, last, now) {
  if (track.muted || !track.enabled || track.readyState !== "live")
    return "Muted";
  return !last ? "Listening…" : now - last > 4500 ? "Quiet" : "Detected";
}

export default function Recorder({
  session,
  paired,
  paused,
  saving,
  saveError,
  details,
  togglePause,
}) {
  const [monitor, setMonitor] = useState(null);
  const [pipError, setPipError] = useState("");
  const [stats, update] = useState({
    levels: [0, 0],
    states: ["Listening…", "Listening…"],
    time: "00:00",
    history: Array(82).fill(0),
    bytes: 0,
  });
  useEffect(() => {
    const last = [0, 0];
    const start = performance.now();
    const history = Array(82).fill(0);
    const title = document.title;
    let previous = "";
    function sample() {
      if (session.closed) return;
      const now = performance.now();
      const { state, bytes, stalled } = session.stats();
      const active = state === "recording";
      const levels = session.meters.map((read) => (active ? read() : 0));
      const states = levels.map((value, i) => {
        if (!active) return "Paused";
        if (value > 0.08) last[i] = now;
        const status = meterStatus(session.inputs[i], last[i], now);
        return status === "Listening…" && now - start > 4500
          ? "No signal"
          : status;
      });
      if (active) {
        history.shift();
        history.push(Math.max(...levels));
      }
      const time = clock(session.elapsed());
      const trouble = active && stalled;
      const label = trouble ? "Check audio" : active ? "REC" : "Paused";
      const summary = label + " " + time + " · CallSaar";
      if (document.title !== summary) document.title = summary;
      const signal = [time, ...states, trouble].join("/");
      if (paired && active && signal !== previous) {
        send("progress", { time, states, stalled: trouble });
        previous = signal;
      }
      update({ levels, states, bytes, time, history: [...history], trouble });
    }
    sample();
    const id = setInterval(sample, 90);
    return () => {
      clearInterval(id);
      document.title = title;
    };
  }, [session, paired]);
  useEffect(() => () => monitor?.close(), [monitor]);

  async function float() {
    if (monitor) {
      monitor.close();
      setMonitor(null);
      return;
    }
    try {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 385,
        height: 345,
      });
      win.document.title = "CallSaar";
      for (const node of document.querySelectorAll(
        'link[rel="stylesheet"],style',
      ))
        win.document.head.append(node.cloneNode(true));
      win.document.body.className = "floating-recorder";
      win.addEventListener("pagehide", () => setMonitor(null), { once: true });
      setMonitor(win);
      setPipError("");
    } catch {
      setPipError(
        "Floating window unavailable. Keep CallSaar visible to monitor audio.",
      );
    }
  }

  const { states, levels, time, bytes, history, trouble } = stats;
  const missing = states.map((s) =>
    ["No signal", "Quiet", "Muted"].includes(s),
  );
  const problem = trouble || missing.some(Boolean);
  const status = paused
    ? "Recording paused"
    : trouble
      ? "Recorder stalled"
      : bytes
        ? "Recording"
        : "Starting recorder…";
  const warning = trouble
    ? "Audio data stopped arriving. Stop and check playback before continuing."
    : missing[1]
      ? session.desktop?"Windows audio is quiet. Check that WhatsApp is playing through the Windows default output and system audio sharing is on.":"Tab audio is quiet. If someone is speaking, check that you shared the call tab with audio."
      : missing[0]
        ? "Your mic is quiet. Speak and check your microphone input."
        : "";
  function panel(compact) {
    return (
      <div className={"rec-console" + (paused ? " held" : "")}>
        <div className="rec-top">
          <strong role="status">
            <i />
            {status}
          </strong>
          {!compact && window.documentPictureInPicture && (
            <button onClick={float}>
              <PictureInPicture2 />
              {monitor ? "Close mini player" : "Float over call"}
            </button>
          )}
          {compact && <b>CallSaar</b>}
        </div>
        <div className="rec-clock">{time}</div>
        {!compact && (
          <svg className="rec-wave" aria-hidden="true" viewBox="0 0 574 84">
            {history.map((v, i) => {
              const h = 2 + v * 78;
              return (
                <rect
                  key={i}
                  x={i * 7}
                  y={42 - h / 2}
                  rx="2"
                  height={h}
                  width="4"
                  opacity={0.2 + i / 105}
                />
              );
            })}
          </svg>
        )}
        <div className="rec-data">
          {bytes < 1048576
            ? Math.round(bytes / 1024) + " KB"
            : (bytes / 1048576).toFixed(1) + " MB"}{" "}
          captured{!compact && <> · {session.tabLabel}</>}
        </div>
        <div className="rec-inputs">
          {["Your mic",session.desktop?"Windows audio":"Tab audio"].map((name, i) => (
            <div key={name}>
              <div className="rec-label">
                {i ? <Monitor size={17} /> : <Mic size={17} />}
                {name}
                <small className={missing[i] ? "quiet" : ""}>
                  {paused ? "Paused" : states[i]}
                </small>
              </div>
              <div
                className="rec-track"
                role="meter"
                aria-label={name}
                aria-valuenow={Math.round(levels[i] * 100)}
              >
                <div style={{ width: (paused ? 0 : levels[i] * 100) + "%" }} />
              </div>
            </div>
          ))}
        </div>
        <div
          className={
            "rec-hint" + ((problem && !paused) || saveError ? " caution" : "")
          }
          aria-live="polite"
        >
          {paused ? (
            saving ? (
              "Saving audio to disk…"
            ) : (
              saveError || "Saved on this computer"
            )
          ) : problem ? (
            <>
              <TriangleAlert size={17} />
              {warning}
            </>
          ) : states.every((s) => s === "Detected") && bytes ? (
            "Audio detected from both sources."
          ) : (
            "Listening for sound from both sources…"
          )}
        </div>
        <div className="buttons">
          <button
            className="secondary"
            disabled={paused && saving}
            onClick={togglePause}
          >
            {paused ? (
              <>
                <Play />
                Resume
              </>
            ) : (
              <>
                <Pause />
                Pause
              </>
            )}
          </button>
          <button className="stop" onClick={() => session.stop()}>
            <Square fill="currentColor" />
            Stop recording
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="rec-wrap">
      {panel(false)}
      {monitor && createPortal(panel(true), monitor.document.body)}
      {pipError && <p role="alert">{pipError}</p>}
      <p>
        {paused
          ? details?.relative
          : "Pause or stop to save to disk. Ending sharing also stops recording."}
      </p>
    </div>
  );
}
