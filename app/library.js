import { useState, useEffect } from "react";
import { AudioLines, Trash2 } from "lucide-react";
import { request } from "./login";

export const audioUrl = (id) => "/api/recordings?id=" + id;
export function Library({ profile, open, removed }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [selected, select] = useState(null);
  async function load(previous = []) {
    setError("");
    try {
      const page = await request(
        "/api/recordings?offset=" + previous.length,
        "GET",
        undefined,
        profile.id,
      );
      setData({ ...page, items: [...previous, ...page.items] });
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function remove() {
    try {
      await request(audioUrl(selected.id), "DELETE", undefined, profile.id);
      removed(selected.id);
      select(null);
      await load();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="library">
      {selected ? (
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
          {!data && !error && "Loading recordings…"}
          {data?.items.length === 0 && (
            <p>Your recordings and uploads will appear here.</p>
          )}
          {data?.items.map((row) => (
            <div key={row.id} className="saved-row">
              <button onClick={() => open(row)}>
                <AudioLines />
                <span>
                  {row.notes?.headline || row.name}
                  {row.transcript && (
                    <small className="preview-text">{row.transcript}</small>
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
export function Transcript({ id, profile, initial }) {
  const [info, setInfo] = useState(initial);
  const [error, setError] = useState("");
  const [attempt, newAttempt] = useState(0);
  const [retryable, setRetryable] = useState(false);
  useEffect(() => {
    if (info?.state !== "pending") return;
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
  }, [id, info?.state, profile.id, attempt]);
  async function retry() {
    try {
      setError("");
      setRetryable(false);
      const result = await request(audioUrl(id), "PUT", undefined, profile.id);
      setInfo(result);
      newAttempt((n) => n + 1);
    } catch (e) {
      setError(e.message);
    }
  }
  if (!info?.state) return null;
  return (
    <div className="excerpt">
      <h3>Short transcript</h3>
      <small>Automatic · First 30 seconds</small>
      <p aria-live="polite">
        {error ||
          info.transcript ||
          (info.state === "silent"
            ? "No clear speech detected."
            : info.state === "failed"
              ? "Couldn’t transcribe locally. Check the audio and local Whisper installation."
              : "Transcribing on this computer…")}
      </p>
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
