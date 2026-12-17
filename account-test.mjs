import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const base = "http://127.0.0.1:3000";
const stamp = Date.now();
const headers = { origin: base, "x-callsaar": "1" };
async function register(name) {
  const res = await fetch(base + "/api/account", {
    method: "POST",
    headers,
    body: JSON.stringify({
      register: true,
      name: name + stamp,
      password: "testing-accounts-" + stamp,
    }),
  });
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  return {
    ...headers,
    cookie: cookie.split(";")[0],
    "x-owner": (await res.json()).user.id,
  };
}
const a = await register("first"),
  b = await register("second");
const api = base + "/api/recordings";
const audio = readFileSync("public/sample.wav");
const payload = Buffer.concat(Array(13).fill(audio));
const upload = await fetch(api + "?name=test.wav", {
  method: "POST",
  headers: { ...a, "content-type": "audio/wav" },
  body: payload,
});
assert.equal(upload.status, 201);
const id = (await upload.json()).id;
const item = api + "?id=" + id;
assert.equal((await fetch(api)).status, 401);
assert.equal((await fetch(item)).status, 401);
assert.equal(
  (await fetch(base + "/api/summarize", { method: "POST", headers })).status,
  401,
);
assert.equal((await fetch(item + "&info=1", { headers: b })).status, 404);
assert.equal((await fetch(item + "&info=1", { headers: a })).status, 200);
assert.equal(
  (
    await fetch(item + "&name=test.wav", {
      method: "POST",
      headers: { ...b, "content-type": "audio/wav" },
      body: audio,
    })
  ).status,
  404,
);
for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
  assert.equal((await fetch(item, { method, headers: b })).status, 404);
}
assert.equal(
  (
    await fetch(item, {
      method: "DELETE",
      headers: { ...a, origin: "https://example.org" },
    })
  ).status,
  401,
);
assert.equal((await (await fetch(api, { headers: b })).json()).items.length, 0);
const res = await fetch(item, { headers: { ...a, range: "bytes=0-39" } });
assert.equal(res.status, 206);
assert.deepEqual(Buffer.from(await res.arrayBuffer()), audio.subarray(0, 40));
assert.equal((await fetch(item, { method: "DELETE", headers: a })).status, 200);
assert.equal((await fetch(item, { headers: a })).status, 404);
await fetch(base + "/api/account", { method: "DELETE", headers: a });
assert.equal((await fetch(api, { headers: a })).status, 401);
console.log(
  "Large uploads, range playback, owner isolation, request origin, deletion and session revocation passed",
);
