import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { createDatabase } from "../scripts/database.mjs";
const song = {
  id: "song-1",
  title: "Test Track",
  artists: [{ id: "artist-1", name: "Test Artist" }],
  durationMs: 180000,
};
function fixture() {
  const DB = createDatabase();
  const env = {
    DB,
    PASSWORD_PEPPER: "test-only-secret-not-used-in-production",
    LOCAL_CLIENT_IP: "test",
  };
  return {
    DB,
    async call(path, method = "GET", data, access, extra = {}) {
      const res = await worker.fetch(
        new Request("http://localhost" + path, {
          method,
          headers: {
            ...(data ? { "content-type": "application/json" } : {}),
            ...(access ? { authorization: `Bearer ${access}` } : {}),
            ...extra,
          },
          ...(data ? { body: JSON.stringify(data) } : {}),
        }),
        env,
        { waitUntil: (p) => p.catch(() => {}) },
      );
      return {
        status: res.status,
        headers: res.headers,
        data: res.status === 204 ? null : await res.json(),
      };
    },
    async register(name) {
      const r = await this.call("/v1/auth/register", "POST", {
        email: `${name}@example.test`,
        username: name,
        password: "Correct horse battery staple!",
        displayName: name,
      });
      assert.equal(r.status, 201);
      return r.data;
    },
  };
}
test("health, CORS, validation and authentication boundary", async () => {
  const f = fixture();
  try {
    assert.equal((await f.call("/health")).status, 200);
    assert.equal((await f.call("/v1/me")).status, 401);
    assert.equal(
      (
        await f.call("/v1/me", "GET", undefined, undefined, {
          "x-user-id": "pretend-admin",
        })
      ).status,
      401,
    );
    const options = await f.call("/v1/me", "OPTIONS");
    assert.equal(options.status, 204);
    assert.equal(options.headers.get("access-control-allow-origin"), "*");
    assert.equal(
      (
        await f.call("/v1/auth/register", "POST", {
          email: "bad",
          password: "short",
        })
      ).status,
      400,
    );
  } finally {
    f.DB.close();
  }
});
test("register/login, password hashing, refresh rotation, expiry and logout", async () => {
  const f = fixture();
  try {
    const account = await f.register("alice");
    const row = f.DB.prepare("SELECT * FROM users WHERE id=?")
      .bind(account.user.id)
      .first();
    assert.notEqual(row.password_hash, "Correct horse battery staple!");
    const session = f.DB.prepare("SELECT * FROM sessions").first();
    assert.notEqual(session.access_hash, account.accessToken);
    assert.equal(
      (
        await f.call("/v1/auth/login", "POST", {
          email: "alice@example.test",
          password: "wrong-password",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await f.call("/v1/auth/register", "POST", {
          email: "alice@example.test",
          username: "alice2",
          password: "long-password",
          displayName: "Alice",
        })
      ).status,
      409,
    );
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, account.accessToken)).data
        .email,
      "alice@example.test",
    );
    const refreshed = await f.call("/v1/auth/refresh", "POST", {
      refreshToken: account.refreshToken,
    });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.data.accessToken, account.accessToken);
    assert.equal(
      (
        await f.call("/v1/auth/refresh", "POST", {
          refreshToken: account.refreshToken,
        })
      ).status,
      401,
    );
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, account.accessToken)).status,
      401,
    );
    assert.equal(
      (
        await f.call(
          "/v1/auth/logout",
          "POST",
          { refreshToken: refreshed.data.refreshToken },
          refreshed.data.accessToken,
        )
      ).status,
      204,
    );
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, refreshed.data.accessToken))
        .status,
      401,
    );
    const login = await f.call("/v1/auth/login", "POST", {
      email: "alice@example.test",
      password: "Correct horse battery staple!",
    });
    assert.equal(login.status, 200);
    f.DB.prepare("UPDATE sessions SET access_expires=0").run();
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, login.data.accessToken)).status,
      401,
    );
  } finally {
    f.DB.close();
  }
});
test("library and playlist ownership, ordered items, stale revisions, history and cascading deletion", async () => {
  const f = fixture();
  try {
    const alice = await f.register("alice"),
      bob = await f.register("bobby");
    const a = alice.accessToken,
      b = bob.accessToken;
    assert.equal(
      (await f.call("/v1/me/library/tracks/song-1", "PUT", { track: song }, a))
        .status,
      204,
    );
    assert.equal(
      (await f.call("/v1/me/library/tracks", "GET", undefined, a)).data.items[0]
        .track.title,
      song.title,
    );
    assert.equal(
      (await f.call("/v1/me/library/tracks", "GET", undefined, b)).data.items
        .length,
      0,
    );
    const created = await f.call(
        "/v1/me/playlists",
        "POST",
        { title: "Private music" },
        a,
      ),
      id = created.data.id;
    assert.equal(created.status, 201);
    assert.equal(
      (await f.call(`/v1/me/playlists/${id}`, "GET", undefined, b)).status,
      404,
    );
    assert.equal(
      (await f.call(`/v1/me/playlists/${id}`, "DELETE", undefined, b)).status,
      404,
    );
    await f.call(
      `/v1/me/playlists/${id}/tracks`,
      "POST",
      { tracks: [song, { ...song, id: "song-2" }] },
      a,
    );
    const read = await f.call(`/v1/me/playlists/${id}`, "GET", undefined, a);
    assert.equal(read.data.trackCount, 2);
    assert.equal(read.data.durationMs, 360000);
    const moved = await f.call(
      `/v1/me/playlists/${id}/items/${read.data.items[1].id}/move`,
      "POST",
      {
        beforeItemId: read.data.items[0].id,
        revision: read.data.playlist.revision,
      },
      a,
    );
    assert.equal(moved.status, 200);
    assert.equal(moved.data.items[0].track.id, "song-2");
    assert.equal(
      (
        await f.call(
          `/v1/me/playlists/${id}/items/${read.data.items[1].id}/move`,
          "POST",
          { beforeItemId: null, revision: read.data.playlist.revision },
          a,
        )
      ).status,
      409,
    );
    await f.call(
      "/v1/me/playback/events",
      "POST",
      {
        trackId: song.id,
        trackSnapshot: song,
        playbackSessionId: "play-1",
        listeningSessionId: "listen-1",
        playedDurationMs: 10000,
        completionRate: 0.1,
      },
      a,
    );
    assert.equal(
      (await f.call("/v1/me/history", "GET", undefined, a)).data.items.length,
      1,
    );
    assert.equal(
      (await f.call("/v1/me/history", "GET", undefined, b)).data.items.length,
      0,
    );
    assert.equal(
      (
        await f.call(
          "/v1/me",
          "DELETE",
          { password: "Correct horse battery staple!" },
          a,
        )
      ).status,
      204,
    );
    assert.equal(
      f.DB.prepare("SELECT COUNT(*) AS n FROM playlists WHERE user_id=?")
        .bind(alice.user.id)
        .first().n,
      0,
    );
  } finally {
    f.DB.close();
  }
});
test("profile privacy and search never expose another account email", async () => {
  const f = fixture();
  try {
    const alice = await f.register("alice"),
      bob = await f.register("bobby");
    assert.equal(
      (
        await f.call(
          `/v1/users/${alice.user.id}`,
          "GET",
          undefined,
          bob.accessToken,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await f.call(
          "/v1/users/me",
          "PATCH",
          { isPublic: true },
          alice.accessToken,
        )
      ).status,
      200,
    );
    const search = await f.call(
      "/v1/users/search?q=alice",
      "GET",
      undefined,
      bob.accessToken,
    );
    assert.equal(search.data.length, 1);
    assert.equal(search.data[0].email, undefined);
    assert.equal(
      (
        await f.call(
          `/v1/users/${alice.user.id}/history`,
          "GET",
          undefined,
          bob.accessToken,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          `/v1/users/${alice.user.id}/follow`,
          "POST",
          {},
          bob.accessToken,
        )
      ).status,
      204,
    );
    assert.equal(
      (
        await f.call(
          `/v1/users/${alice.user.id}`,
          "GET",
          undefined,
          bob.accessToken,
        )
      ).data.followersCount,
      1,
    );
  } finally {
    f.DB.close();
  }
});
test("public registration has a persistent rate limit", async () => {
  const f = fixture();
  try {
    for (let i = 0; i < 10; i++)
      await f.call("/v1/auth/register", "POST", { email: "invalid" });
    assert.equal(
      (await f.call("/v1/auth/register", "POST", { email: "invalid" })).status,
      429,
    );
  } finally {
    f.DB.close();
  }
});
test("heartbeat, unsupported features and cover allowlisting return explicit compatible responses", async () => {
  const f = fixture();
  try {
    const account = await f.register("alice"),
      access = account.accessToken;
    assert.equal(
      (await f.call("/v1/presence/heartbeat", "POST", {}, access)).status,
      200,
    );
    const ranking = await f.call(
      "/v1/leaderboards/global",
      "GET",
      undefined,
      access,
    );
    assert.deepEqual(ranking.data.entries, []);
    assert.equal(ranking.data.type, "global");
    assert.equal(
      (await f.call("/v1/tracks/song-1/lyrics", "GET", undefined, access)).data
        .code,
      "LYRICS_UNAVAILABLE",
    );
    const encoded = btoa(JSON.stringify({ u: "https://127.0.0.1/private" }));
    assert.equal((await f.call("/c/" + encoded)).status, 400);
    const oversized = await f.call("/v1/auth/login", "POST", {
      email: "a".repeat(300000),
    });
    assert.equal(oversized.status, 413);
  } finally {
    f.DB.close();
  }
});
