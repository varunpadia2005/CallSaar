import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  page.setDefaultTimeout(4500);
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle" });
  const click = (name) => page.getByRole("button", { name }).click();
  const see = (text) =>
    page.getByText(text, { exact: false }).first().waitFor();
  await page.screenshot({ path: ".next/desktop.png" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: ".next/mobile.png", fullPage: true });
  await click("Try a sample");
  await page.waitForFunction(
    () => document.querySelector("audio")?.duration > 10,
  );
  await click("Edit");
  await page.getByPlaceholder("Headline").fill("Edited launch");
  await click("Done");
  await click("Copy notes");
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /Edited launch/,
  );
  await click("Start over");
  await page.locator("input").setInputFiles("public/sample.wav");
  await click("Generate notes");
  await see("Gemini is not configured");
  await page.route("**/api/summarize", (r) =>
    r.fulfill({
      json: {
        headline: "Test notes",
        summary: ["One", "Two", "Three"],
        actionItems: [],
      },
    }),
  );
  await click("Retry");
  await see("Test notes");
  await click("Start over");
  await click("Clear and start over");
  console.log("Sample, edit, copy, upload, missing key, retry passed");
  await page.evaluate(() => {
    const ctx = new AudioContext();
    const stream = (f) => {
      const osc = ctx.createOscillator(),
        sink = ctx.createMediaStreamDestination();
      osc.frequency.value = f;
      osc.connect(sink);
      osc.start();
      return sink.stream;
    };
    let count = 0;
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      window.picture = canvas;
      window.video = canvas.captureStream().getVideoTracks()[0];
      return new MediaStream([
        video,
        ...(++count === 1 ? [] : stream(440).getTracks()),
      ]);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      if (count === 2) throw Error();
      return stream(880);
    };
  });
  await click("Record a tab");
  await click("Everyone agrees");
  await see("No tab audio");
  await click("Share again with tab audio");
  await see("Microphone unavailable");
  await click("Share again with tab audio");
  for (const auto of [true, false]) {
    await click("Start recording");
    await see("00:01");
    if (auto)
      await page.evaluate(() => video.dispatchEvent(new Event("ended")));
    else await click("Stop recording");
    await see("Download audio");
    const peaks = await page.evaluate(async () => {
      const clip = await fetch(document.querySelector("audio").src);
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await clip.arrayBuffer());
      const data = buf.getChannelData(0);
      return [440, 880].map((f) =>
        Math.hypot(
          ...[Math.cos, Math.sin].map(
            (fn) =>
              data.reduce(
                (s, x, i) => s + x * fn((i * 2 * Math.PI * f) / buf.sampleRate),
                0,
              ) / data.length,
          ),
        ),
      );
    });
    console.log({ auto, peaks });
    assert(peaks.every((p) => p > 0.04));
    await click("Discard");
    if (auto) {
      await click("Record a tab");
      await click("Everyone agrees");
    }
  }
} finally {
  await browser.close();
}
