import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3000";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  ignoreDefaultArgs: ["--mute-audio"],
  args: [
    "--auto-select-tab-capture-source-by-title=CallSaar synthetic meeting",
  ],
});
try {
  const ctx = await browser.newContext();
  const response = await ctx.request.post(origin + "/api/account", {
    headers: { origin, "x-callsaar": "1" },
    data: {
      name: "capture" + Date.now(),
      register: true,
      password: "synthetic-test-account",
    },
  });
  assert.equal(response.status(), 200);
  const meeting = await ctx.newPage();
  await meeting.setContent(
    "<title>CallSaar synthetic meeting</title><button>Play synthetic call</button>",
  );
  await meeting.evaluate(() => {
    document.querySelector("button").onclick = () => {
      const c = new AudioContext(),
        s = c.createOscillator();
      s.frequency.value = 680;
      const v = c.createGain();
      v.gain.value = 0.025;
      s.connect(v);
      v.connect(c.destination);
      s.start();
    };
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9500);
  await page.goto(origin);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = new AudioContext(),
        s = c.createOscillator(),
        d = c.createMediaStreamDestination();
      s.frequency.value = 360;
      const v = c.createGain();
      v.gain.value = 0.04;
      s.connect(v);
      v.connect(d);
      s.start();
      return d.stream;
    };
  });
  const click = (name) => page.getByRole("button", { name }).click();
  await click("Record a tab");
  await click("Everyone agrees");
  try {
    await page.getByText("Tab audio is quiet", { exact: false }).waitFor();
    console.log(
      "Silent shared tab reported",
      await page.locator(".rec-data").innerText(),
    );
    await meeting.bringToFront();
    await meeting.getByRole("button").click();
    await page
      .getByText("Audio detected from both sources", { exact: false })
      .waitFor();
    await page.bringToFront();
    await page.waitForTimeout(1300);
    await click("Stop recording");
    await page.getByText("Saved on this computer").waitFor();
    const peaks = await page.evaluate(async () => {
      const response = await fetch(document.querySelector("audio").src);
      const buf = await new AudioContext().decodeAudioData(
        await response.arrayBuffer(),
      );
      const data = buf.getChannelData(0).slice(-30000, -6000);
      // Independent audio clocks can drift in phase. Compare 100 ms windows.
      return [360, 680].map((f) => {
        const n = Math.round(buf.sampleRate / 10);
        const powers = [];
        for (let start = 0; start + n <= data.length; start += n) {
          const window = data.subarray(start, start + n);
          powers.push(
            Math.hypot(
              ...[Math.sin, Math.cos].map(
                (fn) =>
                  window.reduce(
                    (sum, x, i) =>
                      sum + x * fn((2 * Math.PI * f * i) / buf.sampleRate),
                    0,
                  ) / n,
              ),
            ),
          );
        }
        return powers.sort((a, b) => a - b)[Math.floor(powers.length / 2)];
      });
    });
    console.log("Native tab capture, signal recovery and playback", peaks);
    assert(peaks.every((p) => p > 0.002));
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(0, 550));
    throw e;
  }
} finally {
  await browser.close();
}
