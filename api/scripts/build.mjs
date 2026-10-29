import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
const key = JSON.parse(await readFile("worker/update-key.json", "utf8"));
const release = (await readFile("worker/releases.js", "utf8"))
  .replace('import updateKey from "./update-key.json" with { type: "json" };', `const updateKey = ${JSON.stringify(key)};`)
  .replace("export async function handleReleaseRequest", "async function handleReleaseRequest");
const worker = (await readFile("worker/index.js", "utf8")).replace('import { handleReleaseRequest } from "./releases.js";', "");
await writeFile("dist/server/index.js", `const handleReleaseRequest = (() => {\n${release}\nreturn handleReleaseRequest;\n})();\n${worker}`);
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
console.log("Built Feel API Worker");
