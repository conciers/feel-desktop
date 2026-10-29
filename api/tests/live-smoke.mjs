import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const base = process.env.FEEL_API_TEST_URL || "http://127.0.0.1:1337";
const suffix = randomBytes(6).toString("hex"),
  password = randomBytes(24).toString("hex");
let account, access;
async function call(path, method = "GET", body, token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, data };
}
try {
  assert.equal((await call("/health")).status, 200);
  assert.equal((await call("/v1/me")).status, 401);
  const registration = await call("/v1/auth/register", "POST", {
    email: `smoke-${suffix}@example.test`,
    username: `smoke_${suffix}`,
    displayName: "Temporary API verification",
    password,
  });
  assert.equal(registration.status, 201, JSON.stringify(registration.data));
  account = registration.data;
  access = account.accessToken;
  const login = await call("/v1/auth/login", "POST", {
    email: account.user.email,
    password,
  });
  assert.equal(login.status, 200);
  access = login.data.accessToken;
  const avatar =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT1UAAAAASUVORK5CYII=";
  const profile = await call(
    "/v1/users/me",
    "PATCH",
    { avatarUrl: avatar },
    access,
  );
  assert.equal(profile.status, 200);
  assert.equal(profile.data.avatarUrl, avatar);
  const connection = await call(
    "/v1/me/connections/discord",
    "GET",
    undefined,
    access,
  );
  assert.equal(connection.status, 200);
  assert.equal(connection.data.connected, false);
  assert.equal(typeof connection.data.configured, "boolean");
  const sessions = await call("/v1/me/sessions", "GET", undefined, access);
  assert.equal(sessions.status, 200);
  assert.equal(sessions.data.length, 2);
  const previous = sessions.data.find((s) => !s.current);
  assert.equal(
    (await call(`/v1/me/sessions/${previous.id}`, "DELETE", undefined, access))
      .status,
    204,
  );
  assert.equal(
    (await call("/v1/me", "GET", undefined, account.accessToken)).status,
    401,
  );
  const styled = await call(
    "/v1/users/me",
    "PATCH",
    {
      profileStyle: {
        nameEffect: "shimmer",
        decoration: "ring",
        accent: "#b7a6ff",
      },
    },
    access,
  );
  assert.equal(styled.status, 200);
  assert.equal(styled.data.profileStyle.nameEffect, "shimmer");
  const created = await call(
    "/v1/me/playlists",
    "POST",
    { title: "Temporary verification playlist" },
    access,
  );
  assert.equal(created.status, 201);
  const listed = await call("/v1/me/playlists", "GET", undefined, access);
  assert(listed.data.items.some((p) => p.id === created.data.id));
  const refresh = await call("/v1/auth/refresh", "POST", {
    refreshToken: login.data.refreshToken,
  });
  assert.equal(refresh.status, 200);
  access = refresh.data.accessToken;
  assert.equal(
    (await call("/v1/me", "GET", undefined, access)).data.id,
    account.user.id,
  );
  console.log(
    "PASS: public health, authentication, persistent playlist writes, login and refresh",
  );
} finally {
  if (account) {
    const removed = await call("/v1/me", "DELETE", { password }, access);
    assert.equal(removed.status, 204);
    console.log("Temporary verification account and data deleted");
  }
}
