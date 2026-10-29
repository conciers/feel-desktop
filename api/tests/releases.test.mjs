import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { handleReleaseRequest } from "../worker/releases.js";
const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const rawKey = publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
function store() {
  const files = new Map();
  return { files, RELEASES: {
    head: async key => files.get(key),
    put: async (key, body, meta) => files.set(key, { ...meta, bytes: new Uint8Array(body) }),
    get: async key => { const data = files.get(key); return data ? { body: new Response(data.bytes).body, json: async () => JSON.parse(new TextDecoder().decode(data.bytes)) } : null; },
  } };
}
function upload(name, content, signingKey = privateKey) {
  const body = Buffer.from(content), path = `/_publish/releases/${name}`;
  const hash = crypto.createHash("sha256").update(body).digest("hex");
  const signature = crypto.sign(null, Buffer.from(`feel-release-v1\nPUT\n${path}\n${hash}\n${body.length}`), signingKey).toString("hex");
  return new Request("https://updates.test"+path, { method: "PUT", headers: { "x-release-signature": signature }, body });
}
test("only signed releases can be written; immutable files cannot be replaced", async () => {
  const env = store();
  assert.equal((await handleReleaseRequest(new Request("https://updates.test/_publish/releases/manifest.json", { method: "PUT", body: "{}" }), env, rawKey)).status, 401);
  const wrong = crypto.generateKeyPairSync("ed25519").privateKey;
  assert.equal((await handleReleaseRequest(upload("manifest.json", "{}", wrong), env, rawKey)).status, 403);
  assert.equal((await handleReleaseRequest(upload("bundles/0.2.29.tar.gz", "bundle"), env, rawKey)).status, 200);
  assert.equal((await handleReleaseRequest(upload("bundles/0.2.29.tar.gz", "changed"), env, rawKey)).status, 409);
  assert.equal(env.files.size, 1);
});
test("public download streams only release parts in order", async () => {
  const env = store();
  await handleReleaseRequest(upload("desktop/0.2.29/part-000", "abc"), env, rawKey);
  await handleReleaseRequest(upload("desktop/0.2.29/part-001", "def"), env, rawKey);
  await handleReleaseRequest(upload("desktop.json", JSON.stringify({ size: 6, sha256: "test", parts: [{ key:"desktop/0.2.29/part-000" },{ key:"desktop/0.2.29/part-001" }] })), env, rawKey);
  const response = await handleReleaseRequest(new Request("https://updates.test/downloads/Feel.exe"), env, rawKey);
  assert.equal(await response.text(), "abcdef");
  assert.equal(response.headers.get("content-length"), "6");
  assert.equal((await handleReleaseRequest(new Request("https://updates.test/updates/../secret"), env, rawKey)), null);
});


test("installer downloads use their own signed manifest and parts", async () => {
  const env = store();
  await handleReleaseRequest(upload("installer/0.2.33/part-000", "setup"), env, rawKey);
  await handleReleaseRequest(upload("installer.json", JSON.stringify({size:5,sha256:"test",parts:[{key:"installer/0.2.33/part-000"}]})),env,rawKey);
  const response=await handleReleaseRequest(new Request("https://updates.test/downloads/FeelSetup.exe"),env,rawKey);
  assert.equal(await response.text(),"setup");
  assert.equal(response.headers.get("content-disposition"),'attachment; filename="FeelSetup.exe"');
  assert.equal((await handleReleaseRequest(new Request("https://updates.test/downloads/Feel.exe"),env,rawKey)).status,404);
});
