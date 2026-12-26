// Publishes finished desktop updates from this PC, without being asked again.
//   setup   run once by "Set up once.bat": finds the key, publishes, starts with Windows from now on
//   watch   runs hidden and looks for a new update every few minutes
//   remove  stops it and takes it away
// It only downloads updates/desktop from the repository, never code to run. The
// key stays where it is, only its place is remembered.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO =
  process.env.FEEL_REPO_URL ||
  "https://raw.githubusercontent.com/conciers/feel-desktop";
const BRANCHES = ["main", "claude/vibrant-lovelace-4s427k"];
const SERVER =
  process.env.FEEL_UPDATE_URL || "https://feel-music-api.qvyl.chatgpt.site";
const EVERY_MS = Number(process.env.FEEL_EVERY_MS) || 5 * 60_000;
const KEY_NAME = "updates-private.pem";

const here = path.dirname(fileURLToPath(import.meta.url));
const home = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local"),
  "FeelPublisher",
);
const startup = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData/Roaming"),
  "Microsoft/Windows/Start Menu/Programs/Startup",
);
const starter = path.join(startup, "Feel publisher.vbs");
const settingsFile = path.join(home, "settings.json");
const logFile = path.join(home, "log.txt");
const updateDir = path.join(home, "updates/desktop");
const door =
  process.platform === "win32"
    ? "\\\\.\\pipe\\feel-publisher"
    : path.join(home, "door");

const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function download(url) {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(`${url.split("?")[0]} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function newer(a, b) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  const at = left.findIndex((part, index) => part !== right[index]);
  return at >= 0 && left[at] > right[at];
}

/** the newest finished update in the repository */
async function newestUpdate() {
  const found = [];
  let problem;
  for (const branch of BRANCHES) {
    const url = `${REPO}/${branch}/updates/desktop`;
    try {
      const text = await download(`${url}/release.json?${Date.now()}`);
      const release = JSON.parse(text);
      if (/^\d+\.\d+\.\d+$/.test(release.version))
        found.push({ url, text, release });
    } catch (error) {
      problem = error;
    }
  }
  if (!found.length) throw problem ?? new Error("There is no update yet.");
  return found.reduce((best, next) =>
    newer(next.release.version, best.release.version) ? next : best,
  );
}

/** a line about what happened, or null when there was nothing to do */
async function publishNewest(keyFile) {
  const { url, text, release } = await newestUpdate();
  const live = JSON.parse(
    await download(`${SERVER}/updates/manifest.json?${Date.now()}`),
  );
  if (!newer(release.version, live.bundleVersion)) return null;
  const bundle = await download(`${url}/bundle.tar.gz?${release.sha256}`);
  if (hash(bundle) !== release.sha256)
    throw new Error("The update is still on its way, trying again later.");
  fs.mkdirSync(updateDir, { recursive: true });
  fs.writeFileSync(path.join(updateDir, "release.json"), text);
  fs.writeFileSync(path.join(updateDir, "bundle.tar.gz"), bundle);

  // the same script GitHub uses: it checks the update, signs it and makes it live
  const FEEL_UPDATE_KEY = fs.readFileSync(keyFile, "utf8");
  const child = spawn(
    process.execPath,
    [path.join(home, "scripts/publish-desktop-update.mjs"), "publish"],
    { env: { ...process.env, FEEL_UPDATE_KEY }, windowsHide: true },
  );
  let said = "";
  child.stdout.on("data", (data) => (said += data));
  child.stderr.on("data", (data) => (said += data));
  const code = await new Promise((done, failed) => {
    child.on("close", done);
    child.on("error", failed);
  });
  const last = said.trim().split("\n").at(-1);
  if (code !== 0) throw new Error(last);
  return last;
}

function log(line) {
  const text = `${new Date().toISOString()} ${line}\n`;
  const old = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : "";
  fs.writeFileSync(logFile, (old + text).slice(-40_000));
}

/** asks a publisher that is already running to stop */
function stopRunning() {
  return new Promise((done) => {
    const socket = net.connect(door);
    socket.on("connect", () => socket.end("stop"));
    socket.on("error", () => done(false));
    socket.on("close", () => done(true));
  });
}

/** only one may run, the newest one stays */
async function takeOver() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const stopped = await stopRunning();
    if (!stopped && process.platform !== "win32")
      fs.rmSync(door, { force: true });
    const opened = await new Promise((done) => {
      const server = net.createServer((socket) => {
        socket.on("error", () => {});
        socket.on("data", () => process.exit(0));
      });
      server.on("error", () => done(false));
      server.listen(door, () => done(true));
    });
    if (opened) return;
    await wait(250);
  }
  process.exit(1);
}

async function watch() {
  await takeOver();
  let before = "";
  for (;;) {
    try {
      const { keyFile } = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
      const done = await publishNewest(keyFile);
      if (done) log(done);
      before = "";
    } catch (error) {
      // the same trouble every few minutes is worth one line
      if (error.message !== before) log(`NOT DONE: ${error.message}`);
      before = error.message;
    }
    await wait(EVERY_MS);
  }
}

/** the usual places first, then it asks */
async function findKey() {
  const saved = fs.existsSync(settingsFile)
    ? JSON.parse(fs.readFileSync(settingsFile, "utf8")).keyFile
    : null;
  const places = [
    process.env.FEEL_RELEASE_KEY_FILE,
    saved,
    ...[..."DCEFGHIJKLMNOPQRSTUVWXYZ"].map(
      (drive) => `${drive}:/Feel-publishing/${KEY_NAME}`,
    ),
    ...[
      "",
      "Desktop",
      "Documents",
      "Downloads",
      "Feel-publishing",
      "Desktop/Feel-publishing",
      "Documents/Feel-publishing",
      "OneDrive/Desktop",
    ].map((folder) => path.join(os.homedir(), folder, KEY_NAME)),
  ].filter(Boolean);
  let file = places.find((place) => fs.existsSync(place));
  if (!file) {
    console.log(`I could not find your publishing key (${KEY_NAME}).`);
    const ask = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const answer = await ask.question(
      "Drag the key file into this window and press Enter: ",
    );
    ask.close();
    file = answer.trim().replace(/^["']|["']$/g, "");
    if (!file || !fs.existsSync(file))
      throw new Error("There is no file at that place.");
  }
  const { publicKeyHex } = JSON.parse(
    fs.readFileSync(path.join(here, "updates.json"), "utf8"),
  );
  let own;
  try {
    own = crypto
      .createPublicKey(fs.readFileSync(file))
      .export({ format: "der", type: "spki" })
      .toString("hex");
  } catch {
    throw new Error(`${file} is not a key.`);
  }
  if (own !== (process.env.FEEL_UPDATE_PUBLIC_KEY || publicKeyHex))
    throw new Error(`${file} is not the key of the Feel app.`);
  return path.resolve(file);
}

async function setup() {
  const keyFile = await findKey();
  const place = (from, to) => {
    const target = path.join(home, to);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(here, from), target);
  };
  place("publisher.mjs", "publisher.mjs");
  place("publish-desktop-update.mjs", "scripts/publish-desktop-update.mjs");
  place("updates.json", "apps/desktop/renderer/shared/config/updates.json");
  fs.writeFileSync(settingsFile, JSON.stringify({ keyFile }, null, 2));

  console.log("Looking for a new version...");
  try {
    console.log(
      (await publishNewest(keyFile)) ?? "The newest version is already live.",
    );
  } catch (error) {
    console.log(`Not published yet: ${error.message}`);
    console.log("It is tried again every few minutes.");
  }

  // starts hidden when you sign in to Windows, no window and no admin rights
  const quoted = (text) => `""${text}""`;
  const script = `CreateObject("WScript.Shell").Run "${quoted(process.execPath)} ${quoted(path.join(home, "publisher.mjs"))} watch", 0, False\r\n`;
  fs.mkdirSync(startup, { recursive: true });
  // utf-16, for names with letters outside of English
  fs.writeFileSync(starter, Buffer.from(`\ufeff${script}`, "utf16le"));
  if (process.platform === "win32")
    spawn("wscript.exe", [starter], { detached: true, stdio: "ignore" })
      .on("error", () => console.log("Restart your PC once to start it."))
      .unref();
  console.log(
    "\nDONE. New versions are published by themselves from now on, while this PC is on.\nYou can delete this folder and the zip.",
  );
}

async function remove() {
  await stopRunning();
  fs.rmSync(starter, { force: true });
  await wait(500);
  fs.rmSync(home, { recursive: true, force: true });
  console.log("The publisher is gone. Your key was not touched.");
}

try {
  await { setup, watch, remove }[process.argv[2]]();
} catch (error) {
  console.error(`\nNOT DONE: ${error.message}`);
  process.exitCode = 1;
}
