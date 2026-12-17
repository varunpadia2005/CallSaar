import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 850 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle" });
  const click = (name) => page.getByRole("button", { name }).click();
  const see = (text) =>
    page.getByText(text, { exact: false }).first().waitFor();
  await page.screenshot({ path: ".next/desktop.png" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: ".next/mobile.png", fullPage: true });
  await click("Create account");
  const username = "smoke" + Date.now();
  await page.locator("#name").fill(username);
  await page.locator("#password").fill("test-only-" + username);
  await click("Create account");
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
  await page
    .locator(".timeline button")
    .filter({ hasText: /Mumbai|Rohit/i }).first()
    .waitFor({ timeout: 55000 });
  console.log("Offline sample transcript displayed");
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
  const other = await page.context().newPage();
  await other.goto("http://127.0.0.1:3000/");
  await other.getByText("Website tab", { exact: true }).waitFor();
  await click("Account");
  await click("Sign out");
  await other.getByText("Create account", { exact: true }).waitFor();
  await other.close();
  console.log("Cross-tab sign-out passed");
  await page.locator("#name").fill(username);
  await page.locator("#password").fill("test-only-" + username);
  await click("Sign in");
  await click("Library");
  await click("Test notes");
  await see("AI-generated");
  await page.waitForFunction(
    () => document.querySelector("audio")?.duration > 10,
  );
  await click("Edit");
  await page.getByPlaceholder("Headline").fill("Retained notes");
  await click("Done");
  await click("Start over");
  await click("Library");
  await see("Retained notes");
  await page
    .locator(".preview-text")
    .filter({ hasText: /Mumbai|Rohit/i })
    .waitFor();
  console.log("Transcript retained in user library");
  await click("Delete sample.wav");
  await click("Delete recording");
  await see("Your recordings and uploads will appear here.");
  await click("Close");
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
  await click("Website tab");
  await click("Everyone agrees");
  await see("No tab audio");
  await click("Share again with tab audio");
  await see("Microphone unavailable");
  await click("Share again with tab audio");
  for (const auto of [true, false]) {
    if (!auto) {
      await see("Not recording yet");
      await click("Start recording");
    }
    await see("00:01");
    await see("Audio detected from both sources");
    assert.match(await page.title(), /^REC/);
    assert.match(await page.locator(".rec-data").innerText(), /^[1-9]/);
    if (auto) {
      await page.setViewportSize({ width: 1280, height: 830 });
      await page.screenshot({ path: ".next/recording.png" });
      if (await page.getByText("Float over call").count()) {
        await click("Float over call");
        await see("Close mini player");
        await click("Close mini player");
      }
    }
    assert.equal(await page.locator(".wave.listening").count(),1);
    await click("Pause");
    await page.locator(".held .wave").waitFor();
    assert.equal(await page.locator(".wave.listening").count(),0);
    await see("Saved on this computer");
    const entry = await page.evaluate(async () => {
      const data = await (await fetch("/api/recordings")).json();
      const item = data.items[0];
      const buffer = await (
        await fetch("/api/recordings?id=" + item.id)
      ).arrayBuffer();
      const decoded = await new AudioContext().decodeAudioData(buffer);
      return { ...item, duration: decoded.duration };
    });
    console.log("Paused file duration", entry.duration);
    assert(entry.duration > 0.4);
    if (!auto) {
      await click("Resume");
      await see("00:02");
    }
    if (auto)
      await page.evaluate(() => video.dispatchEvent(new Event("ended")));
    else await click("Stop recording");
    await see("Download audio");
    await see("Saved on this computer");
    const final = await page.evaluate(
      async () => (await (await fetch("/api/recordings")).json()).items,
    );
    assert.equal(final.length, auto ? 1 : 2);
    assert.equal(final[0].id, entry.id);
    if (!auto) assert(final[0].size > entry.size);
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
    await click("Close recording");
    if (auto) {
      await click("Website tab");
      await page.getByLabel("Check audio before starting").check();
      await click("Everyone agrees");
    }
  }
} finally {
  await browser.close();
}
