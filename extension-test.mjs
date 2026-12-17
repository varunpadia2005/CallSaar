import { chromium } from "playwright-core";
import path from "node:path";
import assert from "node:assert/strict";
const ext = path.resolve("extension");
const ctx = await chromium.launchPersistentContext("", {
  executablePath: process.env.TEST_CHROMIUM || chromium.executablePath(),
  headless: true,
  ignoreDefaultArgs: ["--mute-audio"],
  args: [
    "--enable-unsafe-extension-debugging",
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  ctx.setDefaultTimeout(6000);
  await ctx.addInitScript(() => {
    if (location.origin !== "http://127.0.0.1:3000") return;
    const native = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (options) => {
      if (options.audio.mandatory) {
        const tab = await native(options);

        return tab;
      }
      const c = new AudioContext(),
        osc = c.createOscillator(),
        sink = c.createMediaStreamDestination();
      osc.frequency.value = 430;
      osc.connect(sink);
      osc.start();
      return sink.stream;
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest === this.context.destination) return dest;
      return connect.call(this, dest, ...args);
    };
  });
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const page = ctx.pages()[0];
  const origin = "http://127.0.0.1:3000";
  const registration = await ctx.request.post(origin + "/api/account", {
    headers: { origin, "x-callsaar": "1" },
    data: {
      name: "extension" + Date.now(),
      password: "test-only-password",
      register: true,
    },
  });
  assert.equal(registration.status(), 200);
  await ctx.route("https://**/*", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<button aria-label="End call">End call</button><button>Mute</button><div role="timer">00:00</div>',
    }),
  );
  await page.goto("https://web.whatsapp.com/");
  const banner = page.locator('div[style*="2147483647"]');
  await page.waitForTimeout(1800);
  assert.equal(await banner.count(), 0);
  const cdp = await ctx.newCDPSession(page);
  const { targetInfos } = await cdp.send("Target.getTargets", {
    filter: [{ type: "tab" }],
  });
  const browserSession = await ctx.browser().newBrowserCDPSession();
  async function arm() {
    const opened = ctx.waitForEvent("page");
    await browserSession.send("Extensions.triggerAction", {
      id: new URL(worker.url()).hostname,
      targetId: targetInfos[0].targetId,
    });
    const app = await opened;
    await app.getByText("Everyone agrees · Arm this call").click();
    return app;
  }
  const app = await arm();
  await app.getByText("Armed", { exact: true }).waitFor();
  await page.bringToFront();
  await page.evaluate(() => {
    const audio = new AudioContext(),
      tone = audio.createOscillator();
    tone.frequency.value = 710;
    tone.connect(audio.destination);
    tone.start();
    window.audio = audio;
    let n = 0;
    setInterval(
      () =>
        (document.querySelector("[role=timer]").textContent =
          "00:" + String(++n).padStart(2, "0")),
      1000,
    );
  });
  await app.getByText("Stop recording").waitFor();
  console.log("WhatsApp ringing ignored, pickup started recording");
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector("button").remove());
  await app.getByText("Download audio").waitFor({ timeout: 9000 });
  await banner.waitFor({ state: "detached" });
  const power = await app.evaluate(async () => {
    const response = await fetch(document.querySelector("audio").src);
    const buffer = await new AudioContext().decodeAudioData(
      await response.arrayBuffer(),
    );
    const samples = buffer.getChannelData(0);
    return [710, 430].map((freq) =>
      Math.max(
        ...Array.from(
          { length: Math.floor(samples.length / 4800) },
          (_, index) => {
            const data = samples.subarray(index * 4800, (index + 1) * 4800);
            return Math.hypot(
              ...[Math.sin, Math.cos].map(
                (fn) =>
                  data.reduce(
                    (s, x, i) =>
                      s + x * fn((freq * 2 * Math.PI * i) / buffer.sampleRate),
                    0,
                  ) / data.length,
              ),
            );
          },
        ),
      ),
    );
  });
  console.log(
    "Hang-up stopped recording. Meeting and mic tone strengths",
    power,
  );
  assert(power.every((p) => p > 0.1));
  await app.close();
  await page.goto("https://meet.google.com/test");
  await banner.waitFor();
  const meet = await arm();
  await meet.getByText("Stop recording").waitFor();
  await meet.waitForTimeout(1100);
  await meet.getByText("Stop recording").click();
  await meet.getByText("Download audio").waitFor();
  console.log("In-progress meeting and manual stop passed");
  await meet.close();
  for (const site of [
    "teams.microsoft.com",
    "teams.live.com",
    "us02web.zoom.us",
    "app.zoom.com",
  ]) {
    await page.goto("https://" + site + "/test");
    await banner.waitFor();
    console.log("Call banner on", site);
  }
} finally {
  await ctx.close();
}
