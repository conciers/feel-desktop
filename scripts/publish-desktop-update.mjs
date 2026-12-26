// Publishes updates/desktop to the update server. GitHub runs this, see docs/RELEASING.md.
//   check    looks at the update and the server, needs no key
//   publish  signs with FEEL_UPDATE_KEY and makes the update live
import fs from "node:fs";
import crypto from "node:crypto";
import zlib from "node:zlib";

const root = new URL("../", import.meta.url);
const read = (file) => JSON.parse(fs.readFileSync(new URL(file, root), "utf8"));
const base =
  process.env.FEEL_UPDATE_URL || "https://feel-music-api.qvyl.chatgpt.site";
/** the key every installed app trusts */
const appKey =
  process.env.FEEL_UPDATE_PUBLIC_KEY ||
  read("apps/desktop/renderer/shared/config/updates.json").publicKeyHex;
const release = read("updates/desktop/release.json");
const bundle = new URL("updates/desktop/bundle.tar.gz", root);
const { version, madeFrom, notes } = release;
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function request(url, options = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        ...options,
        signal: AbortSignal.timeout(120000),
      });
      if (response.ok) return response;
      const error = new Error(
        `The update server answered ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
      error.final = response.status < 500 && response.status !== 429;
      throw error;
    } catch (error) {
      if (error.final || attempt === 4) throw error;
      await wait(attempt * 3000);
    }
  }
}
const getLive = async () =>
  (await request(`${base}/updates/manifest.json?${Date.now()}`)).json();

/** a pasted key can lose its line breaks, its first or its last line */
function readKey(text) {
  if (!text?.trim())
    throw new Error(
      "The secret FEEL_UPDATE_KEY is missing. Add it under Settings > Secrets and variables > Actions, then run this again.",
    );
  const body = text
    .replace(/\\n/g, "\n")
    .replace(/-----[^-]+-----/g, "")
    .replace(/[\s"']/g, "");
  let key;
  try {
    key = crypto.createPrivateKey({
      key: Buffer.from(body, "base64"),
      format: "der",
      type: "pkcs8",
    });
  } catch {
    throw new Error(
      "The secret FEEL_UPDATE_KEY is not a complete key. Paste the whole content of updates-private.pem.",
    );
  }
  const own = crypto
    .createPublicKey(key)
    .export({ format: "der", type: "spki" })
    .toString("hex");
  if (own !== appKey)
    throw new Error(
      "The secret FEEL_UPDATE_KEY is a different key, the app would refuse its updates.",
    );
  return key;
}

/** the names in a .tar.gz, only plain files and folders are fine */
function listFiles(bytes) {
  const tar = zlib.gunzipSync(bytes);
  const text = (at, length) =>
    tar.toString("utf8", at, at + length).split("\0")[0];
  const names = [];
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const prefix = text(at + 345, 155);
    const name = (prefix ? `${prefix}/` : "") + text(at, 100);
    if (!["0", "5", ""].includes(text(at + 156, 1)))
      throw new Error(`${name} is not a plain file.`);
    names.push(name);
    const size = parseInt(text(at + 124, 12), 8) || 0;
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return names;
}

function readBundle() {
  const bytes = fs.readFileSync(bundle);
  if (!/^\d+\.\d+\.\d+$/.test(version) || !madeFrom?.length || !notes)
    throw new Error("release.json is not complete.");
  if (hash(bytes) !== release.sha256)
    throw new Error("The update file does not match release.json.");
  const files = listFiles(bytes);
  if (!files.includes("dist/index.html"))
    throw new Error("The update has no start page.");
  const odd = files.find(
    (file) =>
      !file.startsWith("dist/") ||
      file.split("/").includes("..") ||
      file.endsWith(".map"),
  );
  if (odd) throw new Error(`${odd} must not be in the update.`);
  return bytes;
}

async function main() {
  const bytes = readBundle();
  const live = await getLive();
  console.log(`Live: ${live.bundleVersion}. This update: ${version}.`);
  if (live.bundleVersion === version && live.sha256 === release.sha256) {
    console.log("It is already live, there is nothing to do.");
    return;
  }
  // an update made from an older app would take newer things away again
  if (!madeFrom.includes(live.bundleVersion))
    throw new Error(
      `This update was made from ${madeFrom.join(", ")}, not from ${live.bundleVersion}. Nothing was published.`,
    );
  if (process.argv[2] !== "publish") {
    console.log("Ready to publish.");
    return;
  }

  const key = readKey(process.env.FEEL_UPDATE_KEY);
  const sign = (text) =>
    crypto.sign(null, Buffer.from(text), key).toString("hex");
  const put = (name, body) => {
    const pathname = `/_publish/releases/${name}`;
    return request(base + pathname, {
      method: "PUT",
      headers: {
        "content-type": "application/octet-stream",
        "x-release-signature": sign(
          `feel-release-v1\nPUT\n${pathname}\n${hash(body)}\n${body.length}`,
        ),
      },
      body,
    });
  };
  const downloadUrl = `${base}/updates/bundles/${version}.tar.gz`;
  await put(`bundles/${version}.tar.gz`, bytes);
  // apps only look at the manifest, so nobody is offered a file that did not arrive whole
  const arrived = await (await request(downloadUrl)).arrayBuffer();
  if (hash(Buffer.from(arrived)) !== release.sha256)
    throw new Error(
      "The upload did not arrive correctly. Users keep the old version.",
    );
  const manifest = {
    bundleVersion: version,
    minAppVersion: live.minAppVersion,
    channel: live.channel,
    downloadUrl,
    sha256: release.sha256,
    size: bytes.length,
    signature: sign(release.sha256),
    releasedAt: new Date().toISOString(),
    releaseNotes: notes,
  };
  await put("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2)));
  for (let attempt = 0; attempt < 5; attempt++) {
    if ((await getLive()).bundleVersion === version) {
      console.log(`Feel ${version} is live.`);
      return;
    }
    await wait(3000);
  }
  throw new Error("Uploaded, but the server still offers the old version.");
}

try {
  await main();
} catch (error) {
  const cause = error.cause?.code ? ` (${error.cause.code})` : "";
  console.error(
    `${process.env.GITHUB_ACTIONS ? "::error::" : ""}${error.message}${cause}`,
  );
  process.exitCode = 1;
}
