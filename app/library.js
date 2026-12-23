import { useState, useEffect, useRef } from "react";
import { AudioLines, Trash2 } from "lucide-react";
import Commitments from "./commitments";
import { request } from "./login";

export const audioUrl = (id) => "/api/recordings?id=" + id;
export function useDesktopRecording(profile, enabled) {
  const [windows, setWindows] = useState(null);
  const [latest, setLatest] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true,
      timer,
      fetching = false;
    async function refresh() {
      if (!active || fetching) return;
      clearTimeout(timer);
      fetching = true;
      let delay = 1800;
      try {
        const result = await request(
          "/api/recordings?desktop=1",
          "GET",
          undefined,
          profile.id,
        );
        if (active) {
          setLatest(result.latest || null);
          const win = result.windows;
          delay = win?.recording ? 200 : win ? 550 : 1800;
          setWindows((prev) =>
            win?.recording
              ? {
                  ...win,
                  history: [
                    ...(prev?.history || []).slice(-34),
                    Math.min(1, 1.5 * Math.sqrt(Math.max(...win.peaks))),
                  ],
                }
              : win || null,
          );
        }
      } catch {
        if (active) setWindows(null);
      } finally {
        fetching = false;
        if (active) timer = setTimeout(refresh, document.hidden ? 5000 : delay);
      }
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, profile.id]);
  return [latest, setLatest, windows];
}

export function WindowsLink({ profile }) {
  const [message, setMessage] = useState("");
  async function pair() {
    try {
      await request("/api/account", "PUT", undefined, profile.id);
      setMessage(
        "New Windows recordings will save to @" +
          profile.name +
          " during this session.",
      );
    } catch (e) {
      setMessage(e.message);
    }
  }
  return (
    <div className="excerpt mb-4">
      <h3>Windows recorder</h3>
      <p>
        If only one account is signed in, calls link automatically. With
        multiple accounts, choose where new calls go.
      </p>
      <button className="link mt-3" onClick={pair}>
        Link recorder to @{profile.name}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function Library({ profile, open, removed, desktopVersion }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [selected, select] = useState(null);
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState(false);
  const version = useRef(0);
  async function load(previous = []) {
    const ticket = ++version.current;
    setError("");
    try {
      const page = await request(
        "/api/recordings?offset=" +
          previous.length +
          "&q=" +
          encodeURIComponent(query.trim()),
        "GET",
        undefined,
        profile.id,
      );
      if (ticket !== version.current) return;
      setData({ ...page, items: [...previous, ...page.items] });
    } catch (e) {
      if (ticket === version.current) setError(e.message);
    }
  }
  useEffect(() => {
    if (selected) return;
    const timer = setTimeout(() => load(), query ? 220 : 0);
    return () => {
      version.current++;
      clearTimeout(timer);
    };
  }, [desktopVersion, selected, query]);
  async function remove() {
    try {
      await request(audioUrl(selected.id), "DELETE", undefined, profile.id);
      removed(selected.id);
      select(null);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="library">
      {!selected && (
        <div className="speeds mb-4">
          <button aria-pressed={!tasks} onClick={() => setTasks(false)}>
            Recordings
          </button>
          <button aria-pressed={tasks} onClick={() => setTasks(true)}>
            Commitments
          </button>
        </div>
      )}
      {tasks ? (
        <Commitments profile={profile} open={open} />
      ) : selected ? (
        <>
          <p>
            Permanently delete{" "}
            <b>{selected.notes?.headline || selected.name}</b> including the
            local audio file, transcript and notes?
          </p>
          <div className="buttons">
            <button className="secondary" onClick={() => select(null)}>
              Cancel
            </button>
            <button className="stop" onClick={remove}>
              Delete recording
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Saved for <b>@{profile.name}</b> until you delete them.
          </p>
          <input
            type="search"
            className="find mb-3"
            autoFocus
            aria-label="Search all calls"
            placeholder="Search names, transcripts and notes"
            maxLength={180}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setData(null);
            }}
          />
          {!data && !error && "Loading recordings…"}
          {data?.items.length === 0 && (
            <p>
              {query.trim()
                ? "No matching calls. Try a shorter phrase."
                : "Your recordings and uploads will appear here."}
            </p>
          )}
          {data?.items.map((row) => (
            <div key={row.id} className="saved-row">
              <button onClick={() => open(row)}>
                <AudioLines />
                <span>
                  {row.notes?.headline || row.name}
                  {row.state === "pending" && (
                    <small>Transcribing locally…</small>
                  )}
                  {row.hit ? (
                    <small className="preview-text">
                      <b>
                        {Math.floor(row.hit.start / 60)}:
                        {String(Math.floor(row.hit.start % 60)).padStart(
                          2,
                          "0",
                        )}
                      </b>{" "}
                      &middot; {row.hit.text}
                    </small>
                  ) : (
                    row.transcript && (
                      <small className="preview-text">{row.transcript}</small>
                    )
                  )}
                  <small>
                    {new Date(row.created).toLocaleString()} ·{" "}
                    {(row.size / 1048576).toFixed(2)} MB
                  </small>
                </span>
              </button>
              <button
                aria-label={"Delete " + row.name}
                onClick={() => select(row)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {data?.more && (
            <button className="secondary mt-3" onClick={() => load(data.items)}>
              Load more
            </button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
export function Transcript({ id, profile, initial, player }) {
  const [language, setLanguage] = useState("auto");
  const [info, setInfo] = useState(initial);
  const [error, setError] = useState("");
  const [attempt, newAttempt] = useState(0);
  const [retryable, setRetryable] = useState(false);
  useEffect(() => {
    if (
      info?.state !== "pending" &&
      !(
        player &&
        ["ready", "silent"].includes(info?.state) &&
        info.segments === undefined
      )
    )
      return;
    let active = true;
    const timer = setTimeout(() => setRetryable(true), 125000);
    let poll;
    async function update() {
      try {
        const result = await request(
          audioUrl(id) + "&info=1",
          "GET",
          undefined,
          profile.id,
        );
        if (!active) return;
        setInfo(result);
        if (result.state === "pending") poll = setTimeout(update, 2500);
      } catch (e) {
        if (active) setError(e.message);
      }
    }
    update();
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(poll);
    };
  }, [id, info?.state, profile.id, attempt, player]);
  async function retry() {
    try {
      setError("");
      setRetryable(false);
      const result = await request(
        audioUrl(id) + "&language=" + language,
        "PUT",
        undefined,
        profile.id,
      );
      setInfo(result);
      newAttempt((n) => n + 1);
    } catch (e) {
      setError(e.message);
    }
  }
  if (!info?.state) return null;
  return (
    <div className="excerpt">
      <h3>
        {player && info.segments?.length
          ? "Full transcript"
          : "Transcript preview"}
      </h3>
      <small>Processed on this computer</small>
      {player && info.state !== "pending" && (
        <div className="flex flex-wrap gap-3 items-center mt-3">
          <select
            aria-label="Transcript language"
            className="border rounded-lg p-2"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="auto">Detect language</option>
            <option value="hinglish">Hinglish (Roman)</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
          {["ready", "silent"].includes(info.state) && (
            <button className="link" onClick={retry}>
              Transcribe again
            </button>
          )}
        </div>
      )}
      {player && info.segments?.length ? (
        <Timeline player={player} segments={info.segments} />
      ) : (
        <>
          <p aria-live="polite">
            {error ||
              info.transcript ||
              (info.state === "silent"
                ? "No clear speech detected."
                : info.state === "failed"
                  ? "Couldn’t transcribe locally. Check the audio and local Whisper installation."
                  : "Transcribing on this computer…")}
          </p>
        </>
      )}
      {(error ||
        info.state === "failed" ||
        (retryable && info.state === "pending")) && (
        <button className="link mt-3" onClick={retry}>
          Retry transcription
        </button>
      )}
    </div>
  );
}

function Timeline({ player, segments }) {
  const [query, setQuery] = useState("");
  const [time, setTime] = useState(-1);
  const [error, setError] = useState("");
  useEffect(() => {
    const audio = player.current;
    const update = () => setTime(audio.currentTime);
    audio.addEventListener("timeupdate", update);
    return () => audio.removeEventListener("timeupdate", update);
  }, [player]);
  const active = segments.findLast((s) => s.start <= time);
  const matches = segments.filter((s) =>
    s.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  async function play(start) {
    try {
      setError("");
      player.current.currentTime = start;
      await player.current.play();
    } catch {
      setError("Press play on the recording and try again.");
    }
  }
  return (
    <>
      <input
        type="search"
        className="find"
        placeholder="Search this transcript"
        aria-label="Search this transcript"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="timeline">
        {matches.map(({ start, text }, i) => (
          <button
            key={i}
            aria-current={matches[i] === active}
            onClick={() => play(start)}
          >
            <b>
              {Math.floor(start / 60)}:
              {String(Math.floor(start % 60)).padStart(2, "0")}
            </b>
            <span>{text}</span>
          </button>
        ))}
        {!matches.length && <p>No matching words.</p>}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
