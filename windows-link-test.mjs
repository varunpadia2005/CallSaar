import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const folder = mkdtempSync(path.resolve(".next", "desktop-test-"));
const env = { ...process.env, CALLSAAR_DATA_DIR: folder };
const origin = "http://127.0.0.1:3022";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3022"],
  { env, windowsHide: true, stdio: "inherit" },
);
const python = path.resolve(".venv/Scripts/python.exe");
const native = (script) =>
  execFileSync(
    python,
    [
      "-c",
      "import sys;sys.path.insert(0,'server');from desktop_sync import *;" +
        script,
    ],
    { env, windowsHide: true },
  );
let browser;
try {
  for (let i = 0; i < 50; i++) {
    await wait(200);
    assert.equal(server.exitCode, null);
    if (
      await fetch(origin)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  async function create(name) {
    const ctx = await browser.newContext();
    const res = await ctx.request.post(origin + "/api/account", {
      headers: { origin, "x-callsaar": "1" },
      data: { name, password: "synthetic-test-secret", register: true },
    });
    assert.equal(res.status(), 200);
    return ctx;
  }
  const a = await create("first");
  const page = await a.newPage();
  await page.goto(origin);
  await page.getByText("Try a sample").waitFor();
  const inbox = path.join(folder, "desktop-inbox");
  mkdirSync(inbox);
  native(
    "import wave;src=wave.open('public/sample.wav','rb');out=wave.open(str(FOLDER/'CallSaar-test.wav'),'wb');out.setparams(src.getparams());out.writeframes(bytes(301*src.getframerate()*2));out.writeframes(src.readframes(src.getnframes()));out.close()",
  );
  native(
    "assert destination()[1]=='first'; link(FOLDER/'CallSaar-test.wav',destination()[0]); link(FOLDER/'CallSaar-test.wav',destination()[0])",
  );
  await page.getByText("Latest Windows recording").waitFor({ timeout: 9500 });
  await page
    .locator(".desktop-latest .excerpt p")
    .filter({ hasText: /Mumbai|Rohit/i })
    .waitFor({ timeout: 60000 });
  const list = await (await a.request.get(origin + "/api/recordings")).json();
  assert.equal(list.items.length, 1);
  await page.getByText("Open recording").click();
  await page.waitForFunction(
    () => document.querySelector("audio")?.duration > 10,
  );
  page.setDefaultTimeout(7000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const line = page
    .locator(".timeline button")
    .filter({ hasText: /Mumbai|Rohit/i })
    .first();
  await line.click();
  assert(
    await page.evaluate(
      () => document.querySelector("audio").currentTime >= 300,
    ),
  );
  await click("1.5x");
  assert.equal(
    await page.evaluate(() => document.querySelector("audio").playbackRate),
    1.5,
  );
  await page.evaluate(() => document.querySelector("audio").pause());
  await page.getByLabel("Transcript language").selectOption("hinglish");
  await click("Transcribe again");
  await page.getByLabel("Transcript language").waitFor({state:"hidden"});
  await page
    .locator(".timeline button")
    .filter({ hasText: /Mumbai/i })
    .first()
    .waitFor({ timeout: 60000 });
  await click("Write notes locally");
  await page.getByPlaceholder("Headline").fill("Launch decision");
  await page.getByPlaceholder("Point 1").fill("Launch confirmed.");
  await click("Add task");
  await page.getByPlaceholder("Task", { exact: true }).fill("Send invites");
  await page.getByPlaceholder("Owner").fill("Priya");
  await click("Done");
  await click("Draft WhatsApp follow-up");
  await click("Friendly");
  const draft = page.getByLabel("WhatsApp draft");
  assert.match(await draft.inputValue(), /Priya.*Send invites/);
  await draft.fill("Edited locally");
  await click("Start over");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search all calls").fill("Mumbai");
  await page.locator(".preview-text b").waitFor();
  await page.locator(".saved-row button").first().click();
  await page.waitForFunction(
    () => document.querySelector("audio")?.currentTime >= 300,
  );
  await click("Library");
  await click("Commitments");
  await page.getByLabel("Deadline for Send invites").fill("2020-03-01");
  await page.getByText("Overdue").waitFor();
  const download = page.waitForEvent("download");
  await click("Add to calendar");
  assert.match(
    readFileSync(await (await download).path(), "utf8"),
    /DTSTART:20200301T090000/,
  );
  await page.getByRole("checkbox", { name: "Send invites" }).check();
  await page.getByText(/0 pending/).waitFor();
  await click("Close");
  await click("Library");
  await click("Commitments");
  await page.getByText(/0 pending/).waitFor();
  await click("Close");
  console.log(
    "Timed full transcription, search, playback, manual notes, editable draft, reminder and completion passed",
  );
  const b = await create("second");
  assert.deepEqual(
    (await (await b.request.get(origin + "/api/commitments")).json()).calls,
    [],
  );
  assert.deepEqual(
    (await (await b.request.get(origin + "/api/recordings?q=Mumbai")).json())
      .items,
    [],
  );
  native("assert destination() is None");
  assert.equal(
    (await (await b.request.get(origin + "/api/recordings?desktop=1")).json())
      .latest,
    null,
  );
  assert.equal(
    (
      await b.request.get(origin + "/api/recordings?id=" + list.items[0].id)
    ).status(),
    404,
  );
  await page.getByText("Account", { exact: true }).click();
  await page.getByText("Link recorder to @first").click();
  await page.getByText(/New Windows recordings/).waitFor();
  native("assert destination()[1]=='first'");
  await page.getByText("Sign out", { exact: true }).click();
  await page.getByText("Create account", { exact: true }).waitFor();
  native("assert destination()[1]=='second'");
  console.log(
    "Passed automatic linking, no duplicate, live transcript, playback, account isolation, pairing and sign-out",
  );
} finally {
  await browser?.close();
  server.kill();
}
