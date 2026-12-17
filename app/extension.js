export function send(type, data = {}) {
  window.postMessage({ from: "callsaar-app", type, ...data }, location.origin);
}

// The worker routes only the meeting and recorder tabs paired by a toolbar click.
export function connect({
  installed,
  paired,
  capture,
  ended,
  change,
  checked,
}) {
  function receive(e) {
    if (
      e.source !== window ||
      e.origin !== location.origin ||
      e.data?.from !== "callsaar-extension"
    )
      return;
    const { type, live, streamId } = e.data;
    if (type === "probe") checked(live);
    if (type === "installed") installed();
    if (type === "status" && typeof live === "boolean") paired(live);
    if (type === "capture") capture(streamId);
    if (type === "ended") ended();
    if (type === "change") change(live);
  }
  window.addEventListener("message", receive);
  send("ping");
  if (location.hash === "#arm") send("status");
  return () => window.removeEventListener("message", receive);
}
