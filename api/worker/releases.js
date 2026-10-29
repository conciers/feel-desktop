import updateKey from "./update-key.json" with { type: "json" };
const releaseEncoder = new TextEncoder();
const releaseHex = (bytes) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
const releaseBytes = (hex) => Uint8Array.from(hex.match(/../g) || [], x => parseInt(x, 16));
const releaseReply = (message, status = 200) => new Response(JSON.stringify({ message }), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function handleReleaseRequest(request, env, publicKey = updateKey.publicKey) {
  const url = new URL(request.url), p = url.pathname;
  if (!p.startsWith("/updates/") && !p.startsWith("/_publish/releases/") && p !== "/downloads/Feel.exe" && p !== "/downloads/FeelSetup.exe") return null;
  if (!env.RELEASES) return releaseReply("Release storage is unavailable.", 503);
  if (p.startsWith("/_publish/releases/")) {
    if (request.method !== "PUT") return releaseReply("Method not allowed.", 405);
    const key = p.slice("/_publish/releases/".length);
    if (!/^(manifest\.json|desktop\.json|installer\.json|bundles\/\d+\.\d+\.\d+\.tar\.gz|(?:desktop|installer)\/\d+\.\d+\.\d+\/part-\d{3})$/.test(key)) return releaseReply("Invalid release path.", 400);
    const signature = request.headers.get("x-release-signature") || "";
    if (!/^[a-f0-9]{128}$/i.test(signature)) return releaseReply("Publisher authorization required.", 401);
    if (Number(request.headers.get("content-length")) > 16 * 1024 * 1024) return releaseReply("Release part too large.", 413);
    const pieces = []; let length = 0;
    const input = request.body?.getReader();
    if (!input) return releaseReply("Release body is required.", 400);
    while (true) {
      const { done, value } = await input.read(); if (done) break;
      length += value.byteLength;
      if (length > 16 * 1024 * 1024) { await input.cancel(); return releaseReply("Release part too large.", 413); }
      pieces.push(value);
    }
    const body = new Uint8Array(length); let offset = 0;
    for (const piece of pieces) { body.set(piece, offset); offset += piece.byteLength; }
    const sha = releaseHex(await crypto.subtle.digest("SHA-256", body));
    const keyObject = await crypto.subtle.importKey("raw", releaseBytes(publicKey), "Ed25519", false, ["verify"]);
    const message = releaseEncoder.encode(`feel-release-v1\nPUT\n${p}\n${sha}\n${body.byteLength}`);
    if (!await crypto.subtle.verify("Ed25519", keyObject, releaseBytes(signature), message)) return releaseReply("Invalid publisher signature.", 403);
    const previous = await env.RELEASES.head(key);
    if (previous && !key.endsWith(".json")) {
      return previous.customMetadata?.sha256 === sha ? releaseReply("Already uploaded.") : releaseReply("Release files are immutable.", 409);
    }
    await env.RELEASES.put(key, body, { customMetadata: { sha256: sha }, httpMetadata: { contentType: key.endsWith(".json") ? "application/json" : "application/octet-stream" } });
    return releaseReply("Uploaded.");
  }
  if (!["GET", "HEAD"].includes(request.method)) return releaseReply("Method not allowed.", 405);
  if (p === "/downloads/Feel.exe" || p === "/downloads/FeelSetup.exe") {
    const installer = p.endsWith("FeelSetup.exe");
    const info = await env.RELEASES.get(installer ? "installer.json" : "desktop.json");
    if (!info) return releaseReply("Desktop release is not published yet.", 404);
    const manifest = await info.json();
    if (!Array.isArray(manifest.parts) || !manifest.parts.length || !manifest.parts.every(part => /^(?:desktop|installer)\/\d+\.\d+\.\d+\/part-\d{3}$/.test(part.key))) return releaseReply("Invalid release metadata.", 503);
    const responseHeaders = { "content-type": "application/vnd.microsoft.portable-executable", "content-disposition": installer ? 'attachment; filename="FeelSetup.exe"' : 'attachment; filename="Feel.exe"', "content-length": String(manifest.size), "cache-control": "no-store", "x-content-sha256": manifest.sha256, "x-content-type-options": "nosniff" };
    if (request.method === "HEAD") return new Response(null, { headers: responseHeaders });
    let index = 0, reader = null;
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          while (true) {
            if (!reader) {
              if (index >= manifest.parts.length) { controller.close(); return; }
              const object = await env.RELEASES.get(manifest.parts[index++].key);
              if (!object?.body) throw new Error("Release part missing");
              reader = object.body.getReader();
            }
            const { done, value } = await reader.read();
            if (done) { reader.releaseLock(); reader = null; continue; }
            controller.enqueue(value); return;
          }
        } catch (error) { controller.error(error); }
      },
      async cancel(reason) { if (reader) await reader.cancel(reason); },
    });
    return new Response(stream, { headers: responseHeaders });
  }
  const key = p === "/updates/manifest.json" ? "manifest.json" : p.slice("/updates/".length);
  if (key !== "manifest.json" && !/^bundles\/\d+\.\d+\.\d+\.tar\.gz$/.test(key)) return releaseReply("Not found.", 404);
  const object = await env.RELEASES.get(key);
  if (!object) return releaseReply("No update published.", 404);
  return new Response(request.method === "HEAD" ? null : object.body, { headers: { "content-type": key.endsWith(".json") ? "application/json" : "application/gzip", "cache-control": key === "manifest.json" ? "no-store" : "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
