import http from "node:http";
import { Readable } from "node:stream";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import worker from "../worker/index.js";
import { createDatabase } from "./database.mjs";
const state = new URL("../.local/", import.meta.url);
mkdirSync(state, { recursive: true });
const secretPath = new URL("pepper", state);
if (!existsSync(secretPath))
  writeFileSync(secretPath, randomBytes(48).toString("hex"), { mode: 0o600 });
const DB = createDatabase(
  new URL("feel.sqlite", state).pathname.replace(/^\/([A-Z]:)/i, "$1"),
);
const port = Number(process.env.PORT || 1337);
const server = http.createServer(async (req, res) => {
  try {
    const requestHeaders = new Headers();
    for (const [key, value] of Object.entries(req.headers))
      if (value !== undefined && key !== "cf-connecting-ip")
        requestHeaders.set(key, Array.isArray(value) ? value.join(",") : value);
    const request = new Request(`http://localhost:${port}${req.url}`, {
      method: req.method,
      headers: requestHeaders,
      ...(!["GET", "HEAD"].includes(req.method)
        ? { body: Readable.toWeb(req), duplex: "half" }
        : {}),
    });
    const response = await worker.fetch(
      request,
      {
        DB,
        PASSWORD_PEPPER: readFileSync(secretPath, "utf8"),
        LOCAL_CLIENT_IP: req.socket.remoteAddress,
      },
      { waitUntil: (p) => p.catch(() => {}) },
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(
      req.method === "HEAD"
        ? undefined
        : Buffer.from(await response.arrayBuffer()),
    );
  } catch {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "Local server error." }));
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(`Feel API running at http://127.0.0.1:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      DB.close();
      process.exit();
    }),
  );
