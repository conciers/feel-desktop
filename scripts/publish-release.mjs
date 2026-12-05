import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as tar from "tar";

const root = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(root, "apps/desktop/renderer/shared/config/updates.json"), "utf8"));
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const command = process.argv[2] || "prepare";
const directory = process.env.FEEL_RELEASE_DIR || `D:/Feel-build/releases/${version}`;
const keyFile = process.env.FEEL_RELEASE_KEY_FILE || "D:/Feel-publishing/updates-private.pem";
const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
fs.mkdirSync(directory, { recursive: true });
const archive = path.join(directory, `bundle-${version}.tar.gz`);
if (command === "prepare") {
  const forbidden = fs.readdirSync("dist/assets").filter(name => name.endsWith(".map"));
  if (forbidden.length) throw new Error("Source maps must not be included in a public release.");
  tar.create({ file: archive, cwd: root, gzip: true, sync: true }, ["dist"]);
  const bytes = fs.readFileSync(archive), sha256 = hash(bytes);
  const manifest = { bundleVersion: version, minAppVersion: "0.2.29", channel: "stable", downloadUrl: `${config.baseUrl}/updates/bundles/${version}.tar.gz`, sha256, size: bytes.length, signature: crypto.sign(null, Buffer.from(sha256), key).toString("hex"), releasedAt: new Date().toISOString(), releaseNotes: "Feel updates now use verified, signed releases. Private source repositories and credentials are not included in the update feed." };
  fs.writeFileSync(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ directory, archive, size: bytes.length, version }));
} else if (command === "publish") {
  async function put(name, bytes) {
    const pathname = `/_publish/releases/${name}`;
    const signature = crypto.sign(null, Buffer.from(`feel-release-v1\nPUT\n${pathname}\n${hash(bytes)}\n${bytes.length}`), key).toString("hex");
    const response = await fetch(config.baseUrl + pathname, { method: "PUT", headers: { "content-type": "application/octet-stream", "x-release-signature": signature }, body: bytes, signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`Upload ${name} failed (${response.status}): ${await response.text()}`);
  }
  await put(`bundles/${version}.tar.gz`, fs.readFileSync(archive));
  for (const [kind, executable] of [["desktop",process.argv[3]],["installer",process.argv[4]]]) {
  if (executable) {
    const file = fs.openSync(executable, "r"), size = fs.fstatSync(file).size;
    const digest = crypto.createHash("sha256"), parts = [];
    try {
      for (let offset = 0, index = 0; offset < size; index++) {
        const bytes = Buffer.alloc(Math.min(8 * 1024 * 1024, size-offset));
        const count = fs.readSync(file, bytes, 0, bytes.length, offset);
        if (count !== bytes.length) throw new Error("Could not read the complete executable.");
        digest.update(bytes);
        const name = `${kind}/${version}/part-${String(index).padStart(3,"0")}`;
        await put(name, bytes); parts.push({ key: name, size: count, sha256: hash(bytes) }); offset += count;
        console.log(`Desktop release uploaded: ${Math.round(offset/size*100)}%`);
      }
    } finally { fs.closeSync(file); }
    await put(`${kind}.json`, Buffer.from(JSON.stringify({ version, size, sha256: digest.digest("hex"), parts })));
  }
  }
  // Publish the discoverable manifest only after all files are available.
  await put("manifest.json", fs.readFileSync(path.join(directory, "manifest.json")));
  console.log(`Published signed Feel ${version}.`);
} else throw new Error("Use prepare or publish [path-to-Feel.exe].");
