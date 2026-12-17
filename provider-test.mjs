import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
process.env.CALLSAAR_DATA_DIR = mkdtempSync(
  path.join(tmpdir(), "callsaar-tests-"),
);
const { POST } = await import("./app/api/summarize/route.js");
const account = await import("./app/api/account/route.js");
const headers = {
  host: "localhost",
  origin: "http://localhost",
  "x-callsaar": "1",
};
const auth = await account.POST(
  new Request("http://localhost/api/account", {
    headers,
    method: "POST",
    body: JSON.stringify({
      register: true,
      name: "test",
      password: "test-password-unique",
    }),
  }),
);
headers.cookie = auth.headers.get("set-cookie").split(";")[0];
headers["x-owner"] = (await auth.json()).user.id;
import { sample } from "./app/audio.js";

process.env.GEMINI_API_KEY = "test-only";
const wav = readFileSync("public/sample.wav");
async function request(notes) {
  const form = new FormData();
  form.append("audio", new File([wav], "test.wav", { type: "audio/wav" }));
  globalThis.fetch = async (url, options) => {
    const { contents } = JSON.parse(options.body);
    const audio = contents[0].parts[1].inlineData;
    assert.equal(audio.mimeType, "audio/wav");
    assert.equal(audio.data, wav.toString("base64"));
    if (!notes) throw new DOMException("Timeout", "TimeoutError");
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(notes) }] } }],
    });
  };
  return POST(
    new Request("http://localhost/api/summarize", {
      method: "POST",
      body: form,
      headers,
    }),
  );
}
assert.deepEqual(await (await request(sample)).json(), sample);
assert.equal(
  (await request({ ...sample, summary: ["too short"] })).status,
  502,
);
assert.equal(
  (await request({ ...sample, actionItems: [{ task: "Missing fields" }] }))
    .status,
  502,
);
assert.match((await (await request(null)).json()).error, /timed out/);
console.log("Provider request, response validation and timeout tests passed.");
