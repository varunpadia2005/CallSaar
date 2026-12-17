const base = "http://127.0.0.1:3000/";
const storage = chrome.storage.session;
async function notify(id, message) {
  try {
    return await chrome.tabs.sendMessage(id, message, { frameId: 0 });
  } catch {
    return null;
  }
}
async function finish(pair) {
  await storage.remove("pair");
  await notify(pair.source, { type: "mode", mode: "" });
  await notify(pair.app, { type: "ended" });
}
async function arm(tab) {
  const { pair } = await storage.get("pair");
  if (pair) {
    try {
      await chrome.tabs.update(pair.app, { active: true });
      return;
    } catch {
      await finish(pair);
    }
  }
  if (!tab.url?.startsWith("https://")) return;
  let status = await notify(tab.id, { type: "status" });
  if (!status) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["detect.js"],
    });
    status = await notify(tab.id, { type: "status" });
  }
  if (!status) return;
  const app = await chrome.tabs.create({ url: base + "#arm" });
  await storage.set({
    pair: { source: tab.id, app: app.id, origin: new URL(tab.url).origin },
  });
}
chrome.action.onClicked.addListener(arm);
chrome.tabs.onRemoved.addListener(async (id) => {
  const { pair } = await storage.get("pair");
  if (pair && [pair.app, pair.source].includes(id)) await finish(pair);
});
chrome.tabs.onUpdated.addListener(async (id, change) => {
  if (change.status !== "loading") return;
  const { pair } = await storage.get("pair");
  if (pair && (id === pair.source || (id === pair.app && pair.started)))
    await finish(pair);
});
async function handle(msg, sender) {
  const { pair } = await storage.get("pair");
  const id = sender.tab?.id;
  if (!pair || sender.frameId !== 0) return;
  if (id === pair.source) {
    if (msg.type === "stop") await finish(pair);
    if (msg.type === "change") await notify(pair.app, msg);
    return;
  }
  if (id !== pair.app || !sender.url.startsWith(base)) return;
  if (msg.type === "cancel") return finish(pair);
  if (msg.type === "probe" || msg.type === "status")
    return notify(pair.source, { type: "status" });
  if (msg.type === "capture" && !pair.started) {
    const source = await chrome.tabs.get(pair.source);
    if (new URL(source.url).origin !== pair.origin)
      throw Error("Meeting changed");
    const streamId = await chrome.tabCapture.getMediaStreamId({
      targetTabId: pair.source,
      consumerTabId: id,
    });
    await storage.set({ pair: { ...pair, started: true } });
    await notify(pair.source, { type: "mode", mode: "Armed" });
    return { streamId };
  }
  if (msg.type === "paused" && pair.started)
    await notify(pair.source, { type: "mode", mode: "Paused" });
  if (msg.type === "progress" && pair.started) await notify(pair.source, msg);
  if (msg.type === "recording" && pair.started)
    await notify(pair.source, { type: "mode", mode: "Recording" });
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, () => reply(null));
  return true;
});
