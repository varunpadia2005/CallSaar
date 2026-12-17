(() => {
  if (globalThis.callSaarDetector) return;
  globalThis.callSaarDetector = true;
  const whatsapp = location.hostname === "web.whatsapp.com";
  const hangup =
    /hang.?up|end.?call|leave.?(call|meeting|conference)|disconnect.?call|call.?end|कॉल खत्म|कॉल समाप्त/i;
  const mic = /microphone|mute|unmute|mic.?off|toggle.?mic/i;
  let live = false,
    lastSeen = 0,
    dismissed = false,
    mode = "",
    previous = "",
    lastTimer = new WeakMap(),
    tick = 0;
  const host = document.createElement("div");
  host.style.cssText =
    "all:initial;position:fixed;right:18px;top:22px;z-index:2147483647";
  const shadow = host.attachShadow({ mode: "closed" });
  const panel = document.createElement("div");
  panel.style.cssText =
    "background:#143337;color:white;padding:12px 16px;border-radius:14px;box-shadow:0 4px 20px #0002;font:14px/1.5 system-ui;max-width:290px";
  const title = document.createElement("strong"),
    action = document.createElement("button");
  action.style.cssText =
    "font:600 13px system-ui;color:#123632;border:0;padding:7px 12px;background:#a7f3df;border-radius:9px;margin-top:8px;cursor:pointer";
  const feedback = document.createElement("div");
  feedback.style.cssText = "font-size:12px;margin-top:3px";
  panel.append(title, feedback, action);
  shadow.append(panel);
  function render() {
    const state = mode || (live && !dismissed ? "Detected" : "");
    if (state === previous) return;
    previous = state;
    if (!state) {
      host.remove();
      return;
    }
    feedback.textContent = "";
    title.textContent =
      state === "Detected"
        ? "CallSaar · Call detected. Click the CallSaar toolbar icon to record."
        : "CallSaar · " + state;
    action.textContent = mode
      ? mode === "Recording" || mode === "Paused"
        ? "Stop recording"
        : "Cancel"
      : "Dismiss";
    panel.style.background = mode === "Recording" ? "#a52739" : "#143337";
    document.documentElement.append(host);
  }
  action.onclick = (e) => {
    if (!e.isTrusted) return;
    if (mode) chrome.runtime.sendMessage({ type: "stop" });
    else {
      dismissed = true;
      render();
    }
  };
  function connected() {
    const controls = document.querySelectorAll(
      'button,[role="button"],[data-icon],[data-tid],[data-testid*="call"],[aria-label*="hang" i]',
    );
    let end = false,
      audio = false;
    for (const el of controls) {
      const label =
        [
          "aria-label",
          "title",
          "data-icon",
          "data-tid",
          "data-testid",
          "data-tooltip",
          "id",
        ]
          .map((a) => el.getAttribute(a) || "")
          .join(" ") +
        " " +
        (el.textContent.length < 42 ? el.textContent : "");
      if (
        !hangup.test(label) &&
        !mic.test(label) &&
        !/(^|\s)leave(\s|$)/i.test(label)
      )
        continue;
      if (
        !el.getClientRects().length ||
        el.closest('[aria-hidden="true"]:not([data-icon]),[disabled]') ||
        el.checkVisibility?.({ visibilityProperty: true }) === false
      )
        continue;
      if (
        hangup.test(label) ||
        (/(^|\s)leave(\s|$)/i.test(label) &&
          /zoom|teams/.test(location.hostname))
      )
        end = true;
      if (mic.test(label)) audio = true;
    }
    if (!end) {
      if (tick) lastTimer = new WeakMap();
      tick = 0;
      return false;
    }
    if (!whatsapp)
      return (
        audio || /^(meet\.google\.com|teams\.|.*zoom\.)/.test(location.hostname)
      );
    // An outgoing WhatsApp call also has an end button. Wait for a running timer.
    const timers = document.querySelectorAll(
      '[role="timer"],[data-testid*="duration"],[class*="duration"],[role="dialog"] span,[data-testid*="call"] span,span[dir="auto"]',
    );
    const now = Date.now();
    for (const el of timers) {
      const value = el.textContent.trim();
      if (
        !/^(?:\d{1,2}:)?\d{1,2}:\d{2}$/.test(value) ||
        !el.getClientRects().length
      )
        continue;
      const seconds = value.split(":").reduce((n, v) => 60 * n + Number(v), 0);
      const prev = lastTimer.get(el);
      if (
        prev &&
        now - prev.time < 3500 &&
        seconds > prev.seconds &&
        seconds - prev.seconds <= 3
      )
        tick = now;
      lastTimer.set(el, { seconds, time: now });
    }
    return tick > 0 && now - tick < 4500;
  }
  function check() {
    if (!chrome.runtime?.id) {
      clearInterval(id);
      host.remove();
      return;
    }
    if (connected()) lastSeen = Date.now();
    const next = Date.now() - lastSeen < 4000;
    if (next !== live) {
      live = next;
      if (!live) dismissed = false;
      chrome.runtime.sendMessage({ type: "change", live });
      render();
    }
  }
  chrome.runtime.onMessage.addListener((msg, _, reply) => {
    if (msg.type === "progress" && mode === "Recording") {
      title.textContent =
        "● CallSaar · " +
        (msg.stalled ? "Check recorder" : "Recording") +
        " " +
        msg.time;
      feedback.textContent = msg.stalled
        ? "Return to CallSaar to check playback."
        : "Mic · " + msg.states[0] + "   /   Tab · " + msg.states[1];
    }
    if (msg.type === "mode") {
      mode = msg.mode;
      if (!mode) dismissed = true;
      render();
    }
    reply({ live });
  });
  const id = setInterval(check, 750);
  check();
})();
