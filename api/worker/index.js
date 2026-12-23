import { socialRoute } from "./social.js";
import { FEEL_ICON_PNG } from "./feel-icon.js";
import { lyricsProviders } from "./lyrics.js";
import { handleReleaseRequest } from "./releases.js";
// One implementation runs locally and on Workers. Client identity headers are never trusted.
const enc = new TextEncoder();
const ACCESS_MS = 900000,
  REFRESH_MS = 30 * 86400000,
  MAX_BODY = 262144;
const headers = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers":
    "authorization,content-type,if-none-match,x-client-timezone,x-request-id,x-client-version,x-platform,x-user-id,x-user-name,x-session-id,x-feel-signature,x-feel-timestamp,x-feel-nonce",
  "access-control-expose-headers": "date,etag,x-request-id,retry-after",
  "x-content-type-options": "nosniff",
};
class ApiError extends Error {
  constructor(status, message, code = "REQUEST_ERROR") {
    super(message);
    Object.assign(this, { status, code });
  }
}
const fail = (...args) => {
  throw new ApiError(...args);
};
const json = (data, status = 200, extra = {}) =>
  new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { ...headers, date: new Date().toUTCString(), ...extra },
  });
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const unhex = (s) =>
  Uint8Array.from(s.match(/../g) || [], (b) => parseInt(b, 16));
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const now = () => new Date().toISOString();
const number = (value, fallback = 0, max = 100) =>
  Math.max(
    0,
    Math.min(
      max,
      Number.isFinite(Number(value)) ? Math.floor(Number(value)) : fallback,
    ),
  );
function equal(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++)
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
function text(value, name, max = 200, required = true) {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    fail(400, `Invalid ${name}.`, "VALIDATION_ERROR");
  return value.trim();
}
function email(value) {
  const v = text(value, "email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
    fail(400, "Enter a valid email address.", "VALIDATION_ERROR");
  return v;
}
function username(value) {
  const v = text(value, "username", 30).toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(v))
    fail(
      400,
      "Username must contain 3–30 letters, numbers or underscores.",
      "INVALID_USERNAME",
    );
  return v;
}
function password(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 256)
    fail(400, "Use a password of 8–256 characters.", "VALIDATION_ERROR");
  return value;
}
async function hashPassword(
  value,
  pepper,
  salt = hex(crypto.getRandomValues(new Uint8Array(16))),
) {
  const hmac = await crypto.subtle.importKey(
    "raw",
    enc.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const prehash = await crypto.subtle.sign("HMAC", hmac, enc.encode(value));
  const key = await crypto.subtle.importKey("raw", prehash, "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: unhex(salt), iterations: 100000 },
    key,
    256,
  );
  return `pbkdf2-sha256:100000:${salt}:${hex(bits)}`;
}
async function body(request, limit = MAX_BODY) {
  if (Number(request.headers.get("content-length")) > limit)
    fail(413, "Request too large.");
  if (!request.body) return {};
  const reader = request.body.getReader(),
    parts = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      fail(413, "Request too large.");
    }
    parts.push(value);
  }
  if (!total) return {};
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    fail(400, "Expected a JSON object.", "INVALID_JSON");
  }
}
function sql(DB) {
  return {
    first: (q, ...args) =>
      DB.prepare(q)
        .bind(...args)
        .first(),
    all: async (q, ...args) =>
      (
        await DB.prepare(q)
          .bind(...args)
          .all()
      ).results,
    run: async (q, ...args) =>
      DB.prepare(q)
        .bind(...args)
        .run(),
    raw: DB,
    statement: (q, ...args) => DB.prepare(q).bind(...args),
  };
}
function userView(row, self = false) {
  return {
    id: row.id,
    ...(self ? { email: row.email } : {}),
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    profileStyle: JSON.parse(row.profile_style || "{}"),
    isPublic: !!row.is_public,
    showActivity: !!row.show_activity,
    showHistory: !!row.show_history,
    showLikedTracks: !!row.show_liked_tracks,
    participateLeaderboards: !!row.participate_leaderboards,
  };
}
function track(value, id) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "A track snapshot is required.", "TRACK_SNAPSHOT_REQUIRED");
  const result = {
    id: text(id ?? value.id, "track ID", 300),
    title: text(value.title, "track title", 500),
    artists: [],
    durationMs: number(value.durationMs, 0, 86400000),
  };
  if (/^(local[:_-]|feel-local:)/.test(result.id))
    fail(400, "Local tracks stay on this device.");
  if (!Array.isArray(value.artists) || value.artists.length > 30)
    fail(400, "Invalid track artists.");
  result.artists = value.artists.map((a) => ({
    id: text(a.id || a.name, "artist ID", 300),
    name: text(a.name, "artist name", 300),
  }));
  if (value.album)
    result.album = {
      id: text(value.album.id, "album ID", 300),
      title: text(value.album.title, "album title", 500),
    };
  if (
    value.cover &&
    typeof value.cover === "object" &&
    JSON.stringify(value.cover).length < 8000
  )
    result.cover = value.cover;
  if (typeof value.explicit === "boolean") result.explicit = value.explicit;
  return result;
}
function playlistView(p) {
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    isPublic: !!p.is_public,
    ownerId: p.user_id,
    revision: p.revision,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    trackCount: p.track_count ?? 0,
    coverUrls: [],
  };
}
const itemView = (i) => ({
  id: i.id,
  track: JSON.parse(i.track),
  position: i.position,
  addedAt: i.added_at,
});
async function throttle(db, key, limit, window) {
  const bucket = Math.floor(Date.now() / window);
  const k = await digest(`${key}:${bucket}`);
  const row = await db.first(
    "INSERT INTO rate_limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count",
    k,
    (bucket + 1) * window,
  );
  if (row.count > limit)
    fail(429, "Too many requests. Try again later.", "RATE_LIMITED");
}
function validProfileImage(v) {
  const match =
    typeof v === "string" &&
    v.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || v.length > 135000) return false;
  try {
    const b = atob(match[2]);
    return (
      b.length <= 100000 &&
      ((match[1] === "jpeg" && b.startsWith("\xff\xd8\xff")) ||
        (match[1] === "png" && b.startsWith("\x89PNG\r\n\x1a\n")) ||
        (match[1] === "webp" &&
          b.startsWith("RIFF") &&
          b.slice(8, 12) === "WEBP"))
    );
  } catch {
    return false;
  }
}
function requestLocation(request) {
  const cf = request?.cf;
  const geo = [
    cf?.city || request?.headers.get("cf-ipcity"),
    cf?.region || request?.headers.get("cf-region"),
    cf?.country || request?.headers.get("cf-ipcountry"),
  ]
    .filter((value) => value && value !== "XX")
    .join(", ")
    .slice(0, 160);
  if (geo) return geo;
  const zone = request?.headers.get("x-client-timezone") || "";
  return /^[A-Za-z_+-]+(?:\/[A-Za-z_+0-9-]+){1,2}$/.test(zone)
    ? zone.slice(0, 100) + " · time zone"
    : null;
}
async function issueSession(db, user, request) {
  const location = requestLocation(request);
  const agent = request?.headers.get("user-agent")?.slice(0, 300) || null;
  const accessToken = token(),
    refreshToken = token(),
    expires = Date.now() + ACCESS_MS;
  await db.run(
    "INSERT INTO sessions(id,user_id,access_hash,refresh_hash,access_expires,refresh_expires,location,user_agent,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    crypto.randomUUID(),
    user.id,
    await digest(accessToken),
    await digest(refreshToken),
    expires,
    Date.now() + REFRESH_MS,
    location,
    agent,
    now(),
  );
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: new Date(expires).toISOString(),
    user: userView(user, true),
  };
}
async function authenticate(db, request) {
  const access = request.headers
    .get("authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!access) fail(401, "Sign in to continue.", "UNAUTHORIZED");
  const user = await db.first(
    "SELECT u.*,s.id AS session_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.access_hash=? AND s.access_expires>?",
    await digest(access),
    Date.now(),
  );
  if (!user) fail(401, "Your session has expired.", "UNAUTHORIZED");
  return user;
}
async function profile(db, target, viewer) {
  const counts = await db.first(
    "SELECT (SELECT COUNT(*) FROM follows WHERE followed_id=?) AS followers,(SELECT COUNT(*) FROM follows WHERE follower_id=?) AS following,(SELECT COUNT(*) FROM follows WHERE follower_id=? AND followed_id=?) AS followed",
    target.id,
    target.id,
    viewer,
    target.id,
  );
  return {
    ...userView(target, target.id === viewer),
    followersCount: counts.followers,
    followingCount: counts.following,
    isFollowing: !!counts.followed,
    createdAt: target.created_at,
  };
}
async function history(db, id, url) {
  const limit = number(url.searchParams.get("limit") ?? 50, 50, 100) || 50,
    offset = number(url.searchParams.get("cursor") ?? 0, 0, 100000);
  const rows = await db.all(
    "SELECT * FROM playback_events WHERE user_id=? ORDER BY listened_at DESC,id LIMIT ? OFFSET ?",
    id,
    limit + 1,
    offset,
  );
  return {
    items: rows.slice(0, limit).map((row) => ({
      ...JSON.parse(row.data),
      id: row.id,
      listenedAt: row.listened_at,
    })),
    nextCursor: rows.length > limit ? String(offset + limit) : null,
  };
}
async function route(request, env, ctx) {
  const url = new URL(request.url),
    p = url.pathname.replace(/\/+$/, "") || "/",
    method = request.method;
  if (method === "OPTIONS")
    return json(null, 204, { "access-control-max-age": "600" });
  if (
    ["/", "/health", "/healthz", "/v1/health"].includes(p) &&
    ["GET", "HEAD"].includes(method)
  ) {
    if (!env.DB) fail(503, "Database is not configured.");
    await env.DB.prepare("SELECT 1").first();
    return json({
      name: "Feel API",
      status: "ok",
      version: "1.0.0",
      features: [
        "accounts",
        "sessions",
        "library",
        "playlists",
        "history",
        "profiles",
        "follows",
      ],
      docs: "/docs",
      musicSource: "Desktop providers; no server music catalog",
    });
  }
  if (p === "/docs" && method === "GET")
    return json({
      baseUrl: url.origin,
      authentication: "Bearer accessToken; register or login to obtain tokens",
      endpoints: [
        "POST /v1/auth/register",
        "POST /v1/auth/login",
        "POST /v1/auth/refresh",
        "POST /v1/auth/logout",
        "GET /v1/me",
        "DELETE /v1/me",
        "PATCH /v1/users/me",
        "GET /v1/users/search?q=",
        "GET /v1/users/:id",
        "GET|PUT|DELETE /v1/me/library/:kind/:id",
        "GET|POST /v1/me/playlists",
        "GET|PATCH|DELETE /v1/me/playlists/:id",
        "POST /v1/me/playlists/:id/tracks/:trackId",
        "POST /v1/me/playlists/:id/tracks",
        "DELETE /v1/me/playlists/:id/items/:itemId",
        "POST /v1/me/playlists/:id/items/:itemId/move",
        "POST /v1/me/playback/events",
        "GET /v1/me/history",
      ],
      limitations: [
        "Email verification and password reset are not configured",
        "Server music catalog, streaming fallback and lyrics providers are not configured",
        "Update hosting is not configured",
      ],
    });
  if (!env.DB || !env.PASSWORD_PEPPER)
    fail(503, "API configuration is incomplete.", "SERVICE_UNAVAILABLE");
  const db = sql(env.DB),
    ip =
      request.headers.get("cf-connecting-ip") ||
      env.LOCAL_CLIENT_IP ||
      "unknown";
  await throttle(db, `request:${ip}`, 600, 60000);
  if (Math.random() < 0.01)
    ctx.waitUntil(
      db
        .run("DELETE FROM rate_limits WHERE expires<?", Date.now())
        .catch(() => {}),
    );
  if (p.startsWith("/c/") && method === "GET") {
    let target;
    try {
      const encoded = p.slice(3).split(".")[0];
      if (encoded.length > 6000) throw Error();
      target = new URL(
        JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))).u,
      );
    } catch {
      fail(400, "Invalid cover token.");
    }
    const allowed = new Set([
      "i1.sndcdn.com",
      "i2.sndcdn.com",
      "i3.sndcdn.com",
      "i4.sndcdn.com",
      "img.sndcdn.com",
      "a1.sndcdn.com",
    ]);
    if (
      target.protocol !== "https:" ||
      !allowed.has(target.hostname) ||
      target.port ||
      target.username ||
      target.password
    )
      fail(400, "Cover host is not allowed.");
    const upstream = await fetch(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { accept: "image/*" },
    });
    if (
      !upstream.ok ||
      !upstream.headers.get("content-type")?.startsWith("image/")
    )
      fail(502, "Cover is unavailable.");
    if (Number(upstream.headers.get("content-length")) > 8388608)
      fail(413, "Cover is too large.");
    const reader = upstream.body.getReader(),
      chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8388608) {
        await reader.cancel();
        fail(413, "Cover is too large.");
      }
      chunks.push(value);
    }
    return new Response(new Blob(chunks), {
      headers: {
        ...headers,
        "content-type": upstream.headers.get("content-type"),
        "cache-control": "public,max-age=3600",
      },
    });
  }
  if (/^\/(track|album|artist|playlist)$/.test(p) && method === "GET") {
    const id = text(url.searchParams.get("id"), "ID", 300);
    return new Response(null, {
      status: 302,
      headers: {
        ...headers,
        location: `feel:/${p}?id=${encodeURIComponent(id)}`,
      },
    });
  }
  if (p === "/v1/auth/register" && method === "POST") {
    await throttle(db, `register:${ip}`, 10, 3600000);
    const data = await body(request),
      address = email(data.email),
      name = username(data.username),
      pass = password(data.password),
      display = text(data.displayName || name, "display name", 80),
      id = crypto.randomUUID();
    const hash = await hashPassword(pass, env.PASSWORD_PEPPER);
    try {
      await db.run(
        "INSERT INTO users(id,email,username,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)",
        id,
        address,
        name,
        hash,
        display,
        now(),
      );
    } catch (e) {
      if (/UNIQUE/i.test(e.message)) {
        if (/users\.email/i.test(e.message))
          fail(409, "This email is already in use.", "EMAIL_ALREADY_USED");
        fail(409, "This username is already taken.", "USERNAME_TAKEN");
      }
      throw e;
    }
    return json(
      await issueSession(
        db,
        await db.first("SELECT * FROM users WHERE id=?", id),
        request,
      ),
      201,
    );
  }
  if (p === "/v1/auth/login" && method === "POST") {
    await throttle(db, `login:${ip}`, 30, 900000);
    const data = await body(request),
      address = email(data.email),
      pass = password(data.password);
    await throttle(db, `login-account:${address}`, 30, 900000);
    const user = await db.first("SELECT * FROM users WHERE email=?", address),
      salt =
        user?.password_hash.split(":")[2] || "00000000000000000000000000000000";
    const candidate = await hashPassword(pass, env.PASSWORD_PEPPER, salt);
    if (!user || !equal(candidate, user.password_hash))
      fail(401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
    await db.run(
      "DELETE FROM sessions WHERE user_id=? AND refresh_expires<=?",
      user.id,
      Date.now(),
    );
    await db.run(
      "DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE user_id=? ORDER BY refresh_expires DESC LIMIT -1 OFFSET 19)",
      user.id,
    );
    return json(await issueSession(db, user, request));
  }
  if (p === "/v1/auth/refresh" && method === "POST") {
    await throttle(db, `refresh:${ip}`, 120, 900000);
    const data = await body(request),
      hash = await digest(text(data.refreshToken, "refresh token", 128));
    const session = await db.first(
      "SELECT * FROM sessions WHERE refresh_hash=? AND refresh_expires>?",
      hash,
      Date.now(),
    );
    if (!session)
      fail(
        401,
        "Refresh session expired. Sign in again.",
        "INVALID_REFRESH_TOKEN",
      );
    const accessToken = token(),
      refreshToken = token(),
      expires = Date.now() + ACCESS_MS;
    const result = await db.run(
      "UPDATE sessions SET access_hash=?,refresh_hash=?,access_expires=? WHERE id=? AND refresh_hash=?",
      await digest(accessToken),
      await digest(refreshToken),
      expires,
      session.id,
      hash,
    );
    if (result.meta.changes !== 1)
      fail(401, "Refresh token already used.", "INVALID_REFRESH_TOKEN");
    return json({
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(expires).toISOString(),
      user: userView(
        await db.first("SELECT * FROM users WHERE id=?", session.user_id),
        true,
      ),
    });
  }
  if (p === "/v1/auth/logout" && method === "POST") {
    const data = await body(request);
    if (typeof data.refreshToken === "string")
      await db.run(
        "DELETE FROM sessions WHERE refresh_hash=?",
        await digest(data.refreshToken),
      );
    const access = request.headers
      .get("authorization")
      ?.replace(/^Bearer /i, "");
    if (access)
      await db.run(
        "DELETE FROM sessions WHERE access_hash=?",
        await digest(access),
      );
    return json(null, 204);
  }
  if (p === "/v1/oauth/discord/callback")
    return discordCallback(request, env, db, url);
  if(p === "/assets/feel-icon.png" && (method === "GET" || method === "HEAD")) {
    return new Response(method === "HEAD" ? null : Uint8Array.from(atob(FEEL_ICON_PNG), c => c.charCodeAt(0)), {headers:{...headers,"content-type":"image/png","cache-control":"public,max-age=86400"}});
  }
  if (/^\/v1\/artwork\/[a-f0-9-]{36}(?:\.(?:gif|jpg))?$/.test(p) && ["GET","HEAD"].includes(method)) {
    const asset = await db.first(
      "SELECT image FROM artwork_assets WHERE id=?",
      p.split("/").pop().replace(/\.(gif|jpg)$/, ""),
    );
    if (!asset) fail(404, "Artwork not found.");
    const [prefix, encoded] = asset.image.split(",");
    return new Response(
      method === "HEAD" ? null : Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      {
        headers: {
          ...headers,
          "content-type": prefix.slice(5).split(";")[0],
          "content-length": String(atob(encoded).length),
          "content-disposition": `inline; filename="feel-artwork.${prefix.includes("image/gif") ? "gif" : "jpg"}"`,
          "cache-control": "public,max-age=86400",
        },
      },
    );
  }
  const user = await authenticate(db, request);
  if (p === "/v1/me/lyrics/providers" && method === "GET") {
    await throttle(db, `lyrics:${user.id}`, 45, 60000);
    const title = text(url.searchParams.get("title"), "title", 500),
      artist = text(url.searchParams.get("artist"), "artist", 500);
    const provider = url.searchParams.get("provider") || "all";
    if (!["all", "genius"].includes(provider))
      fail(400, "Invalid lyrics provider.");
    return json({
      results: await lyricsProviders(
        {
          title,
          artist,
          durationMs: number(url.searchParams.get("durationMs"), 0, 86400000),
        },
        env,
        provider,
      ),
    });
  }
  if (p.startsWith("/v1/social/")) return socialRoute(request, db, user, url, {json,fail,body,throttle});
  if (p.startsWith("/v1/connect/")) return connectRoute(request, db, user, url);
  if (p === "/v1/me/artwork" && method === "POST") {
    await throttle(db,`artwork:${user.id}`,12,60000);
    const data = await body(request,1_210_000);
    if (
      typeof data.image !== "string" ||
      data.image.length > 1_200_030 ||
      !/^data:image\/(jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(data.image)
    )
      fail(400, "Invalid artwork preview.");
    let bytes;
    try {
      bytes = atob(data.image.split(",")[1]);
    } catch {
      fail(400, "Invalid artwork preview.");
    }
    const gif = data.image.startsWith("data:image/gif;");
    const valid = gif
      ? (bytes.startsWith("GIF87a") || bytes.startsWith("GIF89a")) && bytes.length >= 14 && bytes.endsWith(";") && (bytes.charCodeAt(6) | bytes.charCodeAt(7)<<8) > 0 && (bytes.charCodeAt(6) | bytes.charCodeAt(7)<<8) <= 512 && (bytes.charCodeAt(8) | bytes.charCodeAt(9)<<8) > 0 && (bytes.charCodeAt(8) | bytes.charCodeAt(9)<<8) <= 512 && bytes.length <= 900000
      : bytes.startsWith("\xff\xd8\xff") && bytes.length <= 100000;
    if (!valid)
      fail(400, "Invalid artwork preview.");
    const id = crypto.randomUUID();
    await db.run(
      "INSERT INTO artwork_assets(id,user_id,image) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,image=excluded.image",
      id,
      user.id,
      data.image,
    );
    return json({ url: `${url.origin}/v1/artwork/${id}.${gif ? "gif" : "jpg"}` });
  }
  if (p === "/v1/me/artwork" && method === "DELETE") {
    await db.run("DELETE FROM artwork_assets WHERE user_id=?", user.id);
    return json(null, 204);
  }

  if (p.startsWith("/v1/me/connections/discord"))
    return discordAccount(request, env, db, user, url);
  if (p === "/v1/presence/heartbeat" && method === "POST") {
    await body(request);
    return json({ ok: true }, 200, { "x-feel-heartbeat-interval": "300" });
  }
  if (p === "/v1/me/sessions" && method === "GET") {
    const location = requestLocation(request);
    if (location)
      await db.run(
        "UPDATE sessions SET location=? WHERE id=? AND user_id=? AND (location IS NULL OR location='')",
        location,
        user.session_id,
        user.id,
      );
    const rows = await db.all(
      "SELECT id,location,user_agent,created_at FROM sessions WHERE user_id=? AND refresh_expires>? ORDER BY created_at DESC",
      user.id,
      Date.now(),
    );
    return json(
      rows.map((s) => ({
        id: s.id,
        location: s.location || "Not recorded at sign-in",
        device: /Windows/i.test(s.user_agent || "")
          ? "Windows"
          : /Android|okhttp|Feel Android/i.test(s.user_agent || "")
            ? "Android"
            : /iPhone|iPad/i.test(s.user_agent || "")
              ? "iOS"
              : /Mac/i.test(s.user_agent || "")
                ? "Mac"
                : "Feel session",
        createdAt: s.created_at,
        current: s.id === user.session_id,
      })),
    );
  }
  if (p.startsWith("/v1/me/sessions/") && method === "DELETE") {
    const id = p.slice("/v1/me/sessions/".length);
    if (id === user.session_id)
      fail(400, "Use Sign out to end your current session.");
    await db.run("DELETE FROM sessions WHERE id=? AND user_id=?", id, user.id);
    return json(null, 204);
  }
  if (p === "/v1/me" && method === "GET") return json(userView(user, true));
  if (p === "/v1/me" && method === "DELETE") {
    const data = await body(request),
      hash = await hashPassword(
        password(data.password),
        env.PASSWORD_PEPPER,
        user.password_hash.split(":")[2],
      );
    if (!equal(hash, user.password_hash)) fail(401, "Password is incorrect.");
    await db.run("DELETE FROM users WHERE id=?", user.id);
    return json(null, 204);
  }
  if (p === "/v1/me/credentials" && method === "PATCH") {
    await throttle(db, `credentials:${user.id}`, 10, 900000);
    const data = await body(request);
    if (!Object.hasOwn(data, "email") && !Object.hasOwn(data, "newPassword"))
      fail(400, "Choose an email or password to update.");
    const currentHash = await hashPassword(
      password(data.currentPassword),
      env.PASSWORD_PEPPER,
      user.password_hash.split(":")[2],
    );
    if (!equal(currentHash, user.password_hash))
      fail(403, "Current password is incorrect.", "INCORRECT_PASSWORD");
    const address = Object.hasOwn(data, "email")
      ? email(data.email)
      : user.email;
    const nextHash = Object.hasOwn(data, "newPassword")
      ? await hashPassword(password(data.newPassword), env.PASSWORD_PEPPER)
      : user.password_hash;
    let results;
    try {
      results = await env.DB.batch([
        env.DB.prepare(
          "UPDATE users SET email=?,password_hash=? WHERE id=? AND password_hash=?",
        ).bind(address, nextHash, user.id, user.password_hash),
        env.DB.prepare(
          "DELETE FROM sessions WHERE user_id=? AND id<>? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=? AND email=?)",
        ).bind(user.id, user.session_id, user.id, nextHash, address),
      ]);
    } catch (error) {
      if (
        /users\.email|UNIQUE constraint failed: users.email/i.test(
          error.message,
        )
      )
        fail(409, "This email is already in use.", "EMAIL_ALREADY_USED");
      throw error;
    }
    if (!results[0]?.meta?.changes)
      fail(409, "Your account changed. Please try again.", "ACCOUNT_CHANGED");
    return json({
      user: userView(
        await db.first("SELECT * FROM users WHERE id=?", user.id),
        true,
      ),
    });
  }
  if (p === "/v1/users/me" && method === "PATCH") {
    const data = await body(request),
      fields = [],
      values = [];
    if (Object.hasOwn(data, "profileStyle")) {
      const v = data.profileStyle;
      if (!v || typeof v !== "object" || Array.isArray(v))
        fail(400, "Invalid profile style.");
      const style = {
        nameFont: [
          "default",
          "caveat",
          "spray",
          "beastly",
          "pixel",
          "retro",
          "russo",
          "monoton",
          "pacifico",
          "orbitron",
          "amatic",
          "lobster",
        ].includes(v.nameFont)
          ? v.nameFont
          : "default",
        discordUsername:
          typeof v.discordUsername === "string"
            ? v.discordUsername.trim().slice(0, 32)
            : "",
        nameEffect: [
          "none",
          "shimmer",
          "gradient",
          "animated",
          "neon",
          "cartoon",
          "highlight",
          "3d",
          "retro",
        ].includes(v.nameEffect)
          ? v.nameEffect
          : "none",
        decoration: ["none", "ring", "glow", "discord"].includes(v.decoration)
          ? v.decoration
          : "none",
        decorationUrl: "",
        accent: /^#[a-f0-9]{6}$/i.test(v.accent || "") ? v.accent : "#b7a6ff",
        banner:
          validProfileImage(v.banner) ||
          (/^https:\/\//i.test(v.banner || "") && v.banner.length <= 2048)
            ? v.banner
            : "",
      };
      if (style.decoration === "discord") {
        const linked = await db.first(
          "SELECT profile FROM account_connections WHERE user_id=? AND provider='discord'",
          user.id,
        );
        let decoration = "";
        try {
          decoration = JSON.parse(linked?.profile || "{}").decorationUrl || "";
        } catch {}
        if (
          /^https:\/\/cdn\.discordapp\.com\/avatar-decoration-presets\/[a-zA-Z0-9_]+\.png(?:\?.*)?$/.test(
            decoration,
          )
        )
          style.decorationUrl = decoration;
        else style.decoration = "none";
      }
      fields.push("profile_style=?");
      values.push(JSON.stringify(style));
    }
    for (const [key, column, max] of [
      ["username", "username", 32],
      ["displayName", "display_name", 80],
      ["avatarUrl", "avatar_url", 150000],
      ["bio", "bio", 1000],
    ])
      if (Object.hasOwn(data, key)) {
        const v =
          data[key] === null && key !== "username"
            ? key === "displayName"
              ? user.username
              : null
            : key === "username"
              ? username(data[key])
              : text(data[key], key, max, false);
        if (key === "avatarUrl" && v) {
          if (v.startsWith("data:")) {
            const match = v.match(
              /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/,
            );
            if (!match) fail(400, "Choose a PNG, JPEG or WebP avatar.");
            let bytes;
            try {
              bytes = atob(match[2]);
            } catch {
              fail(400, "Invalid avatar image.");
            }
            if (
              bytes.length > 100000 ||
              !(
                (match[1] === "jpeg" && bytes.startsWith("\xff\xd8\xff")) ||
                (match[1] === "png" && bytes.startsWith("\x89PNG\r\n\x1a\n")) ||
                (match[1] === "webp" &&
                  bytes.startsWith("RIFF") &&
                  bytes.slice(8, 12) === "WEBP")
              )
            )
              fail(400, "Invalid avatar image.");
          } else if (!/^https:\/\//i.test(v) || v.length > 2048)
            fail(400, "Avatar must be an HTTPS URL or an uploaded picture.");
        }
        fields.push(`${column}=?`);
        values.push(v);
      }
    for (const [key, column] of Object.entries({
      isPublic: "is_public",
      showActivity: "show_activity",
      showHistory: "show_history",
      showLikedTracks: "show_liked_tracks",
      participateLeaderboards: "participate_leaderboards",
    }))
      if (Object.hasOwn(data, key)) {
        if (typeof data[key] !== "boolean") fail(400, `Invalid ${key}.`);
        fields.push(`${column}=?`);
        values.push(Number(data[key]));
      }
    if (fields.length)
      try {
        await db.run(
          `UPDATE users SET ${fields.join(",")} WHERE id=?`,
          ...values,
          user.id,
        );
      } catch (e) {
        if (/UNIQUE/i.test(e.message)) fail(409, "Username is taken.");
        throw e;
      }
    return json(
      userView(await db.first("SELECT * FROM users WHERE id=?", user.id), true),
    );
  }
  if (p === "/v1/users/search" && method === "GET") {
    const q = text(url.searchParams.get("q") || "", "query", 80, false);
    if (q.length < 2) return json([]);
    const pattern = `%${q.replace(/[!%_]/g, "!$&")}%`;
    const rows = await db.all(
      "SELECT * FROM users WHERE is_public=1 AND (username LIKE ? ESCAPE '!' OR display_name LIKE ? ESCAPE '!') LIMIT 30",
      pattern,
      pattern,
    );
    return json(
      await Promise.all(rows.map((row) => profile(db, row, user.id))),
    );
  }
  const library = p.match(
    /^\/v1\/me\/library\/(tracks|albums|artists|playlists)(?:\/(.+))?$/,
  );
  if (library) {
    const kind = library[1],
      id = library[2] ? decodeURIComponent(library[2]) : null;
    if (!id && method === "GET") {
      const limit =
          number(url.searchParams.get("limit") ?? 100, 100, 500) || 100,
        offset = number(url.searchParams.get("cursor") ?? 0, 0, 100000);
      const rows = await db.all(
        "SELECT * FROM library WHERE user_id=? AND kind=? ORDER BY created_at DESC,item_id LIMIT ? OFFSET ?",
        user.id,
        kind,
        limit + 1,
        offset,
      );
      return json({
        items: rows
          .slice(0, limit)
          .map((r) =>
            kind === "tracks"
              ? { track: JSON.parse(r.snapshot), likedAt: r.created_at }
              : JSON.parse(r.snapshot),
          ),
        nextCursor: rows.length > limit ? String(offset + limit) : null,
      });
    }
    if (id && method === "DELETE") {
      await db.run(
        "DELETE FROM library WHERE user_id=? AND kind=? AND item_id=?",
        user.id,
        kind,
        id,
      );
      return json(null, 204);
    }
    if (id && method === "PUT") {
      const data = await body(request),
        snapshot =
          kind === "tracks"
            ? track(data.track || data.trackSnapshot, id)
            : { ...(data.snapshot || {}), id: text(id, "item ID", 300) };
      await db.run(
        "INSERT INTO library(user_id,kind,item_id,snapshot,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,kind,item_id) DO UPDATE SET snapshot=excluded.snapshot",
        user.id,
        kind,
        id,
        JSON.stringify(snapshot),
        now(),
      );
      return json(null, 204);
    }
  }
  if (p === "/v1/me/playlists") {
    if (method === "GET")
      return json({
        items: (
          await db.all(
            "SELECT p.*,(SELECT COUNT(*) FROM playlist_items i WHERE i.playlist_id=p.id) AS track_count FROM playlists p WHERE user_id=? ORDER BY updated_at DESC",
            user.id,
          )
        ).map(playlistView),
      });
    if (method === "POST") {
      const count = await db.first(
        "SELECT COUNT(*) AS n FROM playlists WHERE user_id=?",
        user.id,
      );
      if (count.n >= 500) fail(409, "Playlist limit reached.");
      const data = await body(request),
        id = crypto.randomUUID(),
        time = now();
      await db.run(
        "INSERT INTO playlists(id,user_id,title,description,is_public,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
        id,
        user.id,
        text(data.title, "title", 200),
        data.description
          ? text(data.description, "description", 2000, false)
          : null,
        Number(data.isPublic === true),
        time,
        time,
      );
      return json(
        playlistView(await db.first("SELECT * FROM playlists WHERE id=?", id)),
        201,
      );
    }
  }
  const playlistRoute = p.match(/^\/v1\/me\/playlists\/([^/]+)(.*)$/);
  if (playlistRoute) {
    const id = decodeURIComponent(playlistRoute[1]),
      suffix = playlistRoute[2],
      playlist = await db.first(
        "SELECT * FROM playlists WHERE id=? AND user_id=?",
        id,
        user.id,
      );
    if (!playlist) fail(404, "Playlist not found.", "NOT_FOUND");
    const read = async () => {
      const rows = await db.all(
          "SELECT * FROM playlist_items WHERE playlist_id=? ORDER BY position,id",
          id,
        ),
        current = await db.first("SELECT * FROM playlists WHERE id=?", id);
      return {
        playlist: { ...playlistView(current), trackCount: rows.length },
        items: rows.map(itemView),
        trackCount: rows.length,
        durationMs: rows.reduce(
          (sum, row) => sum + JSON.parse(row.track).durationMs,
          0,
        ),
        partial: false,
      };
    };
    const touch = () =>
      db.run(
        "UPDATE playlists SET revision=revision+1,updated_at=? WHERE id=?",
        now(),
        id,
      );
    if (!suffix && method === "GET") return json(await read());
    if (!suffix && method === "DELETE") {
      await db.run(
        "DELETE FROM playlists WHERE id=? AND user_id=?",
        id,
        user.id,
      );
      return json(null, 204);
    }
    if (!suffix && method === "PATCH") {
      const data = await body(request);
      await db.run(
        "UPDATE playlists SET title=?,description=?,is_public=?,revision=revision+1,updated_at=? WHERE id=?",
        data.title === undefined
          ? playlist.title
          : text(data.title, "title", 200),
        data.description === undefined
          ? playlist.description
          : data.description === null
            ? null
            : text(data.description, "description", 2000, false),
        data.isPublic === undefined
          ? playlist.is_public
          : Number(data.isPublic === true),
        now(),
        id,
      );
      return json(
        playlistView(await db.first("SELECT * FROM playlists WHERE id=?", id)),
      );
    }
    const add = suffix.match(/^\/tracks(?:\/(.+))?$/);
    if (add && method === "POST") {
      const data = await body(request),
        tracks = add[1]
          ? [
              track(
                data.track || data.trackSnapshot,
                decodeURIComponent(add[1]),
              ),
            ]
          : Array.isArray(data.tracks) &&
              data.tracks.length > 0 &&
              data.tracks.length <= 100
            ? data.tracks.map((t) => track(t))
            : fail(400, "Send 1–100 track snapshots.");
      const count = await db.first(
        "SELECT COUNT(*) AS n,MAX(position) AS last FROM playlist_items WHERE playlist_id=?",
        id,
      );
      if (count.n + tracks.length > 10000)
        fail(409, "Playlist track limit reached.");
      const time = now(),
        items = tracks.map((t, i) => ({
          id: crypto.randomUUID(),
          track: t,
          position: (count.last ?? -1) + 1 + i,
          addedAt: time,
        }));
      await env.DB.batch(
        items.map((i) =>
          db.statement(
            "INSERT INTO playlist_items(id,playlist_id,track,position,added_at) VALUES(?,?,?,?,?)",
            i.id,
            id,
            JSON.stringify(i.track),
            i.position,
            time,
          ),
        ),
      );
      await touch();
      return json(
        add[1] ? items[0] : { items, added: items.length, rejected: 0 },
        201,
      );
    }
    const item = suffix.match(/^\/items\/([^/]+)(\/move)?$/);
    if (item) {
      const itemId = decodeURIComponent(item[1]),
        found = await db.first(
          "SELECT id FROM playlist_items WHERE id=? AND playlist_id=?",
          itemId,
          id,
        );
      if (!found) fail(404, "Playlist item not found.");
      if (method === "DELETE" && !item[2]) {
        await db.run(
          "DELETE FROM playlist_items WHERE id=? AND playlist_id=?",
          itemId,
          id,
        );
        await touch();
        return json(null, 204);
      }
      if (method === "POST" && item[2]) {
        const data = await body(request);
        if (data.revision !== playlist.revision)
          fail(409, "Playlist changed. Reload and retry.", "REVISION_CONFLICT");
        const rows = await db.all(
            "SELECT id FROM playlist_items WHERE playlist_id=? ORDER BY position,id",
            id,
          ),
          order = rows.map((r) => r.id).filter((v) => v !== itemId),
          before =
            data.beforeItemId === null
              ? order.length
              : order.indexOf(data.beforeItemId);
        if (before < 0) fail(400, "Target item not found.");
        order.splice(before, 0, itemId);
        const statements = order.map((v, i) =>
          db.statement(
            "UPDATE playlist_items SET position=? WHERE id=? AND playlist_id=? AND EXISTS(SELECT 1 FROM playlists WHERE id=? AND revision=?)",
            i,
            v,
            id,
            id,
            data.revision,
          ),
        );
        statements.push(
          db.statement(
            "UPDATE playlists SET revision=revision+1,updated_at=? WHERE id=? AND revision=?",
            now(),
            id,
            data.revision,
          ),
        );
        const changes = await env.DB.batch(statements);
        if (changes.at(-1).meta.changes !== 1)
          fail(409, "Playlist changed. Reload and retry.", "REVISION_CONFLICT");
        return json(await read());
      }
    }
  }
  if (p === "/v1/me/playback/events" && method === "POST") {
    const d = await body(request),
      snapshot = track(d.trackSnapshot, d.trackId),
      data = {
        playbackSessionId: text(
          d.playbackSessionId,
          "playback session ID",
          100,
        ),
        listeningSessionId: text(
          d.listeningSessionId,
          "listening session ID",
          100,
        ),
        track: snapshot,
        playedDurationMs: number(d.playedDurationMs, 0, 86400000),
        completionRate: Math.max(0, Math.min(1, Number(d.completionRate) || 0)),
        completed: d.completed === true,
        skipped: d.skipped === true,
        loopCount: number(d.loopCount, 0, 1000),
        hasSeekBackward: d.hasSeekBackward === true,
        ...(d.context && typeof d.context === "object"
          ? { context: d.context }
          : {}),
      };
    await db.run(
      "INSERT INTO playback_events(id,user_id,playback_session_id,data,listened_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,playback_session_id) DO UPDATE SET data=excluded.data",
      crypto.randomUUID(),
      user.id,
      data.playbackSessionId,
      JSON.stringify(data),
      now(),
    );
    return json(null, 204);
  }
  if (p === "/v1/me/history" && method === "GET")
    return json(await history(db, user.id, url));
  if (p === "/v1/me/recommendations/daily-mixes" && method === "GET") {
    const tracks = (
      await db.all(
        "SELECT snapshot FROM library WHERE user_id=? AND kind='tracks' ORDER BY created_at DESC LIMIT 50",
        user.id,
      )
    ).map((r) => JSON.parse(r.snapshot));
    return json({
      items: tracks.length
        ? [
            {
              id: "your-favorites",
              title: "Your favorites",
              description: "Tracks you saved in Feel",
              clusterArtists: [
                ...new Set(tracks.flatMap((t) => t.artists.map((a) => a.name))),
              ].slice(0, 5),
              trackCount: tracks.length,
              tracks,
            },
          ]
        : [],
      generatedAt: now(),
    });
  }
  const userRoute = p.match(
    /^\/v1\/users\/([^/]+)(?:\/(follow|followers|following|playlists|history))?$/,
  );
  if (userRoute) {
    const key = decodeURIComponent(userRoute[1]),
      action = userRoute[2],
      target = await db.first(
        "SELECT * FROM users WHERE id=? OR username=?",
        key,
        key,
      );
    if (!target || (target.id !== user.id && !target.is_public))
      fail(404, "Profile not found.");
    if (!action && method === "GET")
      return json(await profile(db, target, user.id));
    if (action === "follow") {
      if (target.id === user.id) fail(400, "You cannot follow yourself.");
      if (method === "POST") {
        await db.run(
          "INSERT OR IGNORE INTO follows(follower_id,followed_id,created_at) VALUES(?,?,?)",
          user.id,
          target.id,
          now(),
        );
        return json(null, 204);
      }
      if (method === "DELETE") {
        await db.run(
          "DELETE FROM follows WHERE follower_id=? AND followed_id=?",
          user.id,
          target.id,
        );
        return json(null, 204);
      }
    }
    if (["followers", "following"].includes(action) && method === "GET") {
      const rows =
        action === "followers"
          ? await db.all(
              "SELECT u.* FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.followed_id=? AND u.is_public=1 LIMIT 100",
              target.id,
            )
          : await db.all(
              "SELECT u.* FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.follower_id=? AND u.is_public=1 LIMIT 100",
              target.id,
            );
      return json(await Promise.all(rows.map((r) => profile(db, r, user.id))));
    }
    if (action === "playlists" && method === "GET")
      return json({
        items: (
          await db.all(
            "SELECT * FROM playlists WHERE user_id=? AND (is_public=1 OR user_id=?) LIMIT 500",
            target.id,
            user.id,
          )
        ).map(playlistView),
      });
    if (action === "history" && method === "GET") {
      if (target.id !== user.id && !target.show_history)
        fail(403, "This history is private.");
      return json(await history(db, target.id, url));
    }
  }
  if (p === "/v1/me/lyrics/search" || /^\/v1\/tracks\/[^/]+\/lyrics$/.test(p))
    fail(
      503,
      "A lyrics provider has not been configured.",
      "LYRICS_UNAVAILABLE",
    );
  if (p.startsWith("/v1/catalog/") || /^\/v1\/tracks\/[^/]+\/radio$/.test(p))
    fail(
      503,
      "Use the desktop music provider. Server catalog fallback is not configured.",
      "CATALOG_UNAVAILABLE",
    );
  if (p.startsWith("/v1/explore/"))
    return json({
      items: [],
      window: url.searchParams.get("window") || "7d",
      type: url.searchParams.get("type") || "all",
      generatedAt: now(),
    });
  if (p.startsWith("/v1/leaderboards/"))
    return json({
      type: p.includes("/artist/") ? "artist" : "global",
      targetId: p.includes("/artist/")
        ? decodeURIComponent(p.split("/").at(-1))
        : "global",
      entries: [],
      period: url.searchParams.get("period") || "weekly",
      updatedAt: now(),
    });
  if (/^\/v1\/tracks\/[^/]+\/playback$/.test(p))
    fail(
      503,
      "Server streaming fallback is not configured. Use the desktop provider.",
      "PLAYBACK_UNAVAILABLE",
    );
  if (/^\/v1\/tracks\/[^/]+\/ambient$/.test(p))
    fail(404, "No ambient visual is available.", "NOT_FOUND");
  fail(404, "Endpoint not found.", "NOT_FOUND");
}
async function discordAccount(request, env, db, user, url) {
  const path = url.pathname,
    configured = Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET);
  if (path === "/v1/me/connections/discord" && request.method === "GET") {
    const row = await db.first(
      "SELECT profile,linked_at FROM account_connections WHERE user_id=? AND provider='discord'",
      user.id,
    );
    return json({
      configured,
      connected: Boolean(row),
      profile: row ? JSON.parse(row.profile) : null,
      linkedAt: row?.linked_at || null,
    });
  }
  if (path === "/v1/me/connections/discord" && request.method === "DELETE") {
    await db.run(
      "DELETE FROM account_connections WHERE user_id=? AND provider='discord'",
      user.id,
    );
    return json(null, 204);
  }
  if (
    path === "/v1/me/connections/discord/authorize" &&
    request.method === "POST"
  ) {
    if (!configured)
      fail(
        503,
        "Discord linking needs a developer application. See the setup instructions.",
        "DISCORD_NOT_CONFIGURED",
      );
    await throttle(db, `discord:${user.id}`, 10, 600000);
    const state = token(),
      verifier = token();
    const challenge = btoa(
      String.fromCharCode(
        ...new Uint8Array(
          await crypto.subtle.digest("SHA-256", enc.encode(verifier)),
        ),
      ),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    await db.run(
      "DELETE FROM oauth_states WHERE expires<? OR user_id=?",
      Date.now(),
      user.id,
    );
    await db.run(
      "INSERT INTO oauth_states(state_hash,user_id,verifier,expires) VALUES(?,?,?,?)",
      await digest(state),
      user.id,
      verifier,
      Date.now() + 600000,
    );
    const params = new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      redirect_uri:
        env.DISCORD_REDIRECT_URI || `${url.origin}/v1/oauth/discord/callback`,
      response_type: "code",
      scope: "identify",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      prompt: "consent",
    });
    return json({ url: `https://discord.com/oauth2/authorize?${params}` });
  }
  fail(404, "Endpoint not found.");
}
async function discordCallback(request, env, db, url) {
  if (request.method !== "GET") fail(405, "Method not allowed.");
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET)
    fail(503, "Discord linking is not configured.", "DISCORD_NOT_CONFIGURED");
  const state = text(url.searchParams.get("state"), "OAuth state", 128);
  const pending = await db.first(
    "DELETE FROM oauth_states WHERE state_hash=? AND expires>? RETURNING *",
    await digest(state),
    Date.now(),
  );
  if (!pending)
    fail(
      400,
      "This linking request expired or was already used.",
      "INVALID_OAUTH_STATE",
    );
  if (url.searchParams.has("error"))
    fail(400, "Discord linking was cancelled.", "OAUTH_CANCELLED");
  const issuer = url.searchParams.get("iss");
  if (issuer && issuer !== "https://discord.com")
    fail(400, "Unexpected OAuth issuer.");
  const code = text(url.searchParams.get("code"), "authorization code", 512);
  const response = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      code_verifier: pending.verifier,
      redirect_uri:
        env.DISCORD_REDIRECT_URI || `${url.origin}/v1/oauth/discord/callback`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    fail(502, "Discord could not finish linking. Please start again.");
  const authorization = await response.json();
  if (!authorization.access_token)
    fail(502, "Discord did not return an access token.");
  try {
    const identity = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { authorization: `Bearer ${authorization.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!identity.ok) fail(502, "Could not read your Discord profile.");
    const account = await identity.json();
    if (!/^\d{5,25}$/.test(account.id) || typeof account.username !== "string")
      fail(502, "Discord returned an invalid profile.");
    const profile = {
      id: account.id,
      username: account.username,
      displayName: account.global_name || account.username,
      decorationUrl: /^[a-zA-Z0-9_]+$/.test(
        account.avatar_decoration_data?.asset || "",
      )
        ? `https://cdn.discordapp.com/avatar-decoration-presets/${account.avatar_decoration_data.asset}.png?size=240&passthrough=true`
        : null,
      avatarUrl:
        account.avatar && /^[a-zA-Z0-9_]+$/.test(account.avatar)
          ? `https://cdn.discordapp.com/avatars/${account.id}/${account.avatar}.png?size=128`
          : null,
    };
    try {
      await db.run(
        "INSERT INTO account_connections(user_id,provider,external_id,profile,linked_at) VALUES(?,'discord',?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET external_id=excluded.external_id,profile=excluded.profile,linked_at=excluded.linked_at",
        pending.user_id,
        account.id,
        JSON.stringify(profile),
        now(),
      );
    } catch (error) {
      if (/UNIQUE/i.test(error.message))
        fail(
          409,
          "That Discord account is linked to another Feel account.",
          "DISCORD_ALREADY_LINKED",
        );
      throw error;
    }
    return new Response(
      '<!doctype html><meta charset="utf-8"><title>Discord linked · Feel</title><body style="background:#101012;color:white;font:18px system-ui;padding:12vh 10vw"><h1>Discord is linked.</h1><p>You can return to Feel and close this tab.</p></body>',
      {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy":
            "default-src 'none'; style-src 'unsafe-inline'",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } finally {
    try {
      await fetch("https://discord.com/api/oauth2/token/revoke", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: env.DISCORD_CLIENT_ID,
          client_secret: env.DISCORD_CLIENT_SECRET,
          token: authorization.access_token,
          token_type_hint: "access_token",
        }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {}
  }
}
export default {
  async fetch(request, env, ctx = { waitUntil: () => {} }) {
    const forwarded = request.headers.get("x-feel-authorization");
    if (forwarded && !request.headers.has("authorization")) {
      const headers = new Headers(request.headers);
      headers.set("authorization", forwarded);
      request = new Request(request, { headers });
    }
    const requestId = crypto.randomUUID();
    try {

      const release = await handleReleaseRequest(request, env);
      if (release) return release;
      if (env.RELEASES) {
        const config = await env.DB.prepare(
          "SELECT value FROM config WHERE key='password_pepper'",
        ).first();
        env = { ...env, PASSWORD_PEPPER: config?.value || env.PASSWORD_PEPPER };
      }
      const response = await route(request, env, ctx);
      response.headers.set("x-request-id", requestId);
      return response;
    } catch (error) {
      const known = error instanceof ApiError;
      if (!known)
        console.error(
          JSON.stringify({ requestId, error: error?.name || "Error" }),
        );
      return json(
        {
          message: known
            ? error.message
            : "The server could not process this request.",
          code: known ? error.code : "INTERNAL_ERROR",
          requestId,
        },
        known ? error.status : 500,
        known && error.status === 429 ? { "retry-after": "60" } : {},
      );
    }
  },
};

// Account-scoped device control. A live session is required for every request.
function connectSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Invalid player state.");
  const bounded = (v, min, max, fallback = 0) =>
    Math.min(
      max,
      Math.max(min, Number.isFinite(Number(v)) ? Number(v) : fallback),
    );
  const snapshot = {
    status: [
      "playing",
      "paused",
      "loading",
      "buffering",
      "idle",
      "error",
    ].includes(value.status)
      ? value.status
      : "idle",
    positionMs: bounded(value.positionMs, 0, 86400000),
    durationMs: bounded(value.durationMs, 0, 86400000),
    volume: bounded(value.volume, 0, 1, 1),
    rate: bounded(value.rate, 0.25, 4, 1),
    pitch: bounded(value.pitch, -24, 24),
    repeat: ["off", "all", "one"].includes(value.repeat) ? value.repeat : "off",
    shuffle: !!value.shuffle,
    track: null,
    queue: [],
  };
  const stateTrack = (v) => {
    if (typeof v?.id !== "string") fail(400, "Invalid track state.");
    const id = v.id;
    if (/^(local[:_-]|feel-local:)/.test(id))
      return {
        id: text(id, "track ID", 300),
        title: text(v.title, "track title", 500),
        artists: Array.isArray(v.artists)
          ? v.artists
              .slice(0, 30)
              .map((a) => ({ name: text(a.name, "artist name", 300) }))
          : [],
        durationMs: bounded(v.durationMs, 0, 86400000),
      };
    return track(v);
  };
  if (value.track) snapshot.track = stateTrack(value.track);
  if (Array.isArray(value.queue))
    snapshot.queue = value.queue.slice(0, 100).map(stateTrack);
  if (JSON.stringify(snapshot).length > 120000)
    fail(400, "Player state is too large.");
  return snapshot;
}
function connectCommand(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Invalid player command.");
  const type = value.type,
    p = value.payload || {};
  const numeric = (key, min, max) => {
    if (
      typeof p[key] !== "number" ||
      !Number.isFinite(p[key]) ||
      p[key] < min ||
      p[key] > max
    )
      fail(400, "Invalid command value.");
    return { [key]: p[key] };
  };
  let payload = {};
  if (["play", "pause", "next", "previous", "clearQueue"].includes(type)) {
  } else if (type === "seek") payload = numeric("positionMs", 0, 86400000);
  else if (type === "setVolume") payload = numeric("volume", 0, 1);
  else if (type === "setRate") payload = numeric("rate", 0.25, 4);
  else if (type === "setPitch") payload = numeric("semitones", -24, 24);
  else if (type === "setRepeat") {
    if (!["off", "all", "one"].includes(p.mode))
      fail(400, "Invalid repeat mode.");
    payload = { mode: p.mode };
  } else if (type === "setShuffle") {
    if (typeof p.enabled !== "boolean") fail(400, "Invalid shuffle value.");
    payload = { enabled: p.enabled };
  } else if (type === "setEq") {
    if (
      !Array.isArray(p.gains) ||
      p.gains.length !== 10 ||
      p.gains.some(
        (v) =>
          typeof v !== "number" || !Number.isFinite(v) || v < -12 || v > 12,
      )
    )
      fail(400, "Invalid equalizer values.");
    payload = { gains: p.gains };
  } else if (["playTrack", "queueTrack", "playNext", "like"].includes(type)) {
    payload = { track: track(p.track) };
    if (type === "playTrack" && Array.isArray(p.queue)) {
      if (p.queue.length > 100)
        fail(400, "Remote queue can contain at most 100 tracks.");
      payload.queue = p.queue.map((t) => track(t));
    }
  } else if (type === "removeQueueTrack") payload = numeric("index", 0, 10000);
  else fail(400, "Unknown player command.");
  return { type, payload };
}
const CONNECT_CONTROLLED_MS = 1500;
const CONNECT_PLAYING_MS = 6000;
// stays well below the 30s after which a device counts as offline
const CONNECT_IDLE_MS = 15000;
const CONNECT_WATCH_MS = 15000;
/** quick answers only while somebody is looking at this device or controlling it */
function connectPace(watchedAt, commands, status, stamp) {
  if (commands > 0 || stamp - watchedAt < CONNECT_WATCH_MS)
    return CONNECT_CONTROLLED_MS;
  return status === "playing" || status === "loading"
    ? CONNECT_PLAYING_MS
    : CONNECT_IDLE_MS;
}
async function connectRoute(request, db, user, url) {
  const p = url.pathname,
    method = request.method,
    stamp = Date.now();
  if (p === "/v1/connect/devices" && method === "GET") {
    // "all" while the device list is open, a device ID while that one is followed
    const watch = (url.searchParams.get("watch") || "").slice(0, 100);
    if (watch)
      await db.run(
        "UPDATE connect_devices SET watched_at=? WHERE user_id=? AND (id=? OR ?='all') AND updated_at>? AND watched_at<?",
        stamp,
        user.id,
        watch,
        watch,
        stamp - 120000,
        stamp - 4000,
      );
    const rows = await db.all(
      "SELECT id,name,platform,state,updated_at FROM connect_devices WHERE user_id=? AND updated_at>? ORDER BY updated_at DESC",
      user.id,
      stamp - 120000,
    );
    return json({
      devices: rows.map((d) => ({
        id: d.id,
        name: d.name,
        platform: d.platform,
        state: JSON.parse(d.state),
        updatedAt: d.updated_at,
        ageMs: Math.max(0, stamp - d.updated_at),
      })),
    });
  }
  if (p === "/v1/connect/sync" && method === "POST") {
    const data = await body(request),
      id = text(data.deviceId, "device ID", 100),
      name = text(data.name, "device name", 80),
      platform = text(data.platform, "platform", 24),
      state = connectSnapshot(data.state || {});
    const previous = await db.first(
      "SELECT session_id,state,updated_at,watched_at FROM connect_devices WHERE user_id=? AND id=?",
      user.id,
      id,
    );
    const previousState = previous ? JSON.parse(previous.state) : null;
    const changed =
      !previous ||
      previous.session_id !== user.session_id ||
      stamp - previous.updated_at >= 5000 ||
      previousState.status !== state.status ||
      previousState.track?.id !== state.track?.id ||
      (Array.isArray(data.acknowledge) && data.acknowledge.length > 0);
    if (changed)
      await db.run(
        "INSERT INTO connect_devices(user_id,id,session_id,name,platform,state,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET session_id=excluded.session_id,name=excluded.name,platform=excluded.platform,state=excluded.state,updated_at=excluded.updated_at",
        user.id,
        id,
        user.session_id,
        name,
        platform,
        JSON.stringify(state),
        stamp,
      );
    if (Array.isArray(data.acknowledge)) {
      if (data.acknowledge.length > 25) fail(400, "Too many acknowledgements.");
      for (const ack of data.acknowledge) {
        if (!Number.isSafeInteger(ack?.id) || ack.id < 1)
          fail(400, "Invalid command acknowledgement.");
        await db.run(
          "UPDATE connect_commands SET acknowledged_at=?,result=? WHERE user_id=? AND target_id=? AND id=? AND acknowledged_at IS NULL",
          stamp,
          JSON.stringify({
            ok: ack.ok === true,
            error:
              typeof ack.error === "string"
                ? ack.error.slice(0, 300)
                : undefined,
          }),
          user.id,
          id,
          ack.id,
        );
      }
    }
    const commands = await db.all(
      "SELECT id,command,created_at FROM connect_commands WHERE user_id=? AND target_id=? AND acknowledged_at IS NULL AND expires_at>? ORDER BY id LIMIT 25",
      user.id,
      id,
      stamp,
    );
    if (
      !previous ||
      Math.floor(previous.updated_at / 60000) !== Math.floor(stamp / 60000)
    )
      await db.run(
        "DELETE FROM connect_commands WHERE user_id=? AND expires_at<?",
        user.id,
        stamp - 600000,
      );
    return json({
      commands: commands.map((c) => ({
        id: c.id,
        ...JSON.parse(c.command),
        createdAt: c.created_at,
      })),
      serverTime: stamp,
      nextSyncMs: connectPace(
        previous?.watched_at || 0,
        commands.length,
        state.status,
        stamp,
      ),
    });
  }
  const target = p.match(/^\/v1\/connect\/devices\/([^/]+)\/commands$/);
  if (target && method === "POST") {
    await throttle(db, `connect:${user.id}`, 120, 60000);
    const id = text(decodeURIComponent(target[1]), "device ID", 100),
      data = await body(request),
      requestId = text(data.requestId, "request ID", 100);
    const device = await db.first(
      "SELECT id FROM connect_devices WHERE user_id=? AND id=? AND updated_at>?",
      user.id,
      id,
      stamp - 30000,
    );
    if (!device)
      fail(404, "This device is offline or unavailable.", "DEVICE_OFFLINE");
    const command = connectCommand(data.command);
    await db.run(
      "INSERT INTO connect_commands(user_id,source_session,target_id,request_id,command,created_at,expires_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,request_id) DO NOTHING",
      user.id,
      user.session_id,
      id,
      requestId,
      JSON.stringify(command),
      stamp,
      stamp + 30000,
    );
    await db.run(
      "UPDATE connect_devices SET watched_at=? WHERE user_id=? AND id=?",
      stamp,
      user.id,
      id,
    );
    const queued = await db.first(
      "SELECT id,target_id,command FROM connect_commands WHERE user_id=? AND request_id=?",
      user.id,
      requestId,
    );
    if (queued.target_id !== id || queued.command !== JSON.stringify(command))
      fail(409, "Request ID was already used for another device.");
    return json({ id: queued.id, accepted: true }, 202);
  }
  const receipt = p.match(/^\/v1\/connect\/commands\/(\d+)$/);
  if (receipt && method === "GET") {
    const row = await db.first(
      "SELECT id,acknowledged_at,result,expires_at FROM connect_commands WHERE user_id=? AND id=?",
      user.id,
      Number(receipt[1]),
    );
    if (!row) fail(404, "Command not found.");
    return json({
      id: row.id,
      status: row.acknowledged_at
        ? "acknowledged"
        : row.expires_at < stamp
          ? "expired"
          : "pending",
      result: row.result ? JSON.parse(row.result) : null,
    });
  }
  fail(404, "Device control endpoint not found.");
}
