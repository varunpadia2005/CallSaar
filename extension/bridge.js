if (location.origin === "http://127.0.0.1:3000") {
  const send = (type, data = {}) =>
    window.postMessage(
      { from: "callsaar-extension", type, ...data },
      location.origin,
    );
  chrome.runtime.onMessage.addListener((msg, _, reply) => {
    send(msg.type, { live: msg.live });
    reply(true);
  });
  window.addEventListener("message", async (e) => {
    if (
      e.source !== window ||
      e.origin !== location.origin ||
      e.data?.from !== "callsaar-app"
    )
      return;
    const { type } = e.data;
    if (type === "ping") return send("installed");
    if (
      ![
        "status",
        "probe",
        "capture",
        "cancel",
        "recording",
        "paused",
        "progress",
      ].includes(type)
    )
      return;
    const result = await chrome.runtime
      .sendMessage(
        type === "progress"
          ? {
              type,
              time: e.data.time,
              states: e.data.states,
              stalled: e.data.stalled,
            }
          : { type },
      )
      .catch(() => null);
    if (type === "probe" || type === "status" || type === "capture")
      send(type, result || {});
  });
}
