import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, copyFileSync } from "node:fs";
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
  const wav = path.join(inbox, "CallSaar-test.wav");
  copyFileSync("public/sample.wav", wav);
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
  const b = await create("second");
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
