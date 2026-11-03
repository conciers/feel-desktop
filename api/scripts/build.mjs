import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
const key = JSON.parse(await readFile("worker/update-key.json", "utf8"));
const icon = await readFile("worker/feel-icon.js", "utf8");
const release = (await readFile("worker/releases.js", "utf8"))
  .replace('import updateKey from "./update-key.json" with { type: "json" };', `const updateKey = ${JSON.stringify(key)};`)
  .replace("export async function handleReleaseRequest", "async function handleReleaseRequest");
const lyrics = (await readFile("worker/lyrics.js", "utf8")).replace(/export /g, "");
const social = (await readFile("worker/social.js", "utf8")).replace("export async function socialRoute", "async function socialRoute");
const worker = (await readFile("worker/index.js", "utf8")).replace('import { handleReleaseRequest } from "./releases.js";', "").replace('import { lyricsProviders } from "./lyrics.js";', "").replace('import { socialRoute } from "./social.js";', "").replace('import { FEEL_ICON_PNG } from "./feel-icon.js";',icon.replace('export ',''));
await writeFile("dist/server/index.js", `const handleReleaseRequest = (() => {\n${release}\nreturn handleReleaseRequest;\n})();\n${lyrics}
${social}
${worker}`);
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
console.log("Built Feel API Worker");
