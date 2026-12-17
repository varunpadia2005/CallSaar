import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POST } from "./app/api/summarize/route.js";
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
