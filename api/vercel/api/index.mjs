import { Readable } from "node:stream";
import { waitUntil } from "@vercel/functions";
import worker from "../../worker/index.js";
import { connect, d1, readPepper } from "../lib/database.mjs";

const client = connect();
const DB = client && d1(client);
let pepper;

async function environment(address) {
  // kept only once it was read, a failed read is tried again
  pepper ??= client ? await readPepper(client) : undefined;
  return {
    DB,
    PASSWORD_PEPPER: pepper,
    LOCAL_CLIENT_IP: address,
    DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID,
    DISCORD_CLIENT_SECRET: process.env.DISCORD_CLIENT_SECRET,
    DISCORD_REDIRECT_URI: process.env.DISCORD_REDIRECT_URI,
    GENIUS_ACCESS_TOKEN: process.env.GENIUS_ACCESS_TOKEN,
  };
}

function toRequest(req) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    // rate limits count by address, a caller must not choose its own
    if (value !== undefined && name !== "cf-connecting-ip")
      headers.set(name, Array.isArray(value) ? value.join(",") : value);
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host ?? "");
  const origin = `${local ? "http" : "https"}://${req.headers.host}`;
  const hasBody = !["GET", "HEAD"].includes(req.method);
  return new Request(new URL(req.url, origin), {
    method: req.method,
    headers,
    ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
  });
}

export default async function handler(req, res) {
  try {
    // vercel sets this header itself and drops what the caller sent
    const address = String(req.headers["x-real-ip"] ?? "unknown");
    const response = await worker.fetch(
      toRequest(req),
      await environment(address),
      { waitUntil },
    );
    res.statusCode = response.status;
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(
      req.method === "HEAD"
        ? undefined
        : Buffer.from(await response.arrayBuffer()),
    );
  } catch (error) {
    console.error(error?.name, error?.code);
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ message: "Service temporarily unavailable" }));
  }
}
