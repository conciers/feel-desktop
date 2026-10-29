import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { createDatabase } from "../scripts/database.mjs";
function setup() {
  const DB = createDatabase();
  const env = {
    DB,
    PASSWORD_PEPPER: "test-only",
    LOCAL_CLIENT_IP: "profile-test",
  };
  return {
    DB,
    env,
    async call(path, method = "GET", data, token, extraHeaders = {}) {
      const response = await worker.fetch(
        new Request("https://feel.test" + path, {
          method,
          headers: {
            ...extraHeaders,
            ...(data ? { "content-type": "application/json" } : {}),
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          ...(data ? { body: JSON.stringify(data) } : {}),
        }),
        env,
        { waitUntil: (p) => p.catch(() => {}) },
      );
      return {
        status: response.status,
        data:
          response.status === 204
            ? null
            : response.headers.get("content-type")?.includes("application/json")
              ? await response.json()
              : await response.text(),
      };
    },
    async register(name) {
      return (
        await this.call("/v1/auth/register", "POST", {
          email: `${name}@example.test`,
          username: name,
          displayName: name,
          password: "password-123",
        })
      ).data;
    },
  };
}
test("uploaded raster avatar persists and unsafe SVG avatar is rejected", async () => {
  const f = setup();
  try {
    const account = await f.register("avatar_user");
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT1UAAAAASUVORK5CYII=";
    const result = await f.call(
      "/v1/users/me",
      "PATCH",
      { avatarUrl: png },
      account.accessToken,
    );
    assert.equal(result.status, 200);
    assert.equal(result.data.avatarUrl, png);
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, account.accessToken)).data
        .avatarUrl,
      png,
    );
    assert.equal(
      (
        await f.call(
          "/v1/users/me",
          "PATCH",
          { avatarUrl: "data:image/svg+xml;base64,PHN2Zy8+" },
          account.accessToken,
        )
      ).status,
      400,
    );
  } finally {
    f.DB.close();
  }
});
test("Discord linking is honestly unavailable without developer credentials", async () => {
  const f = setup();
  try {
    const account = await f.register("discord_user");
    assert.equal((await f.call("/v1/me/connections/discord")).status, 401);
    const status = await f.call(
      "/v1/me/connections/discord",
      "GET",
      undefined,
      account.accessToken,
    );
    assert.equal(status.data.configured, false);
    assert.equal(status.data.connected, false);
    assert.equal(
      (
        await f.call(
          "/v1/me/connections/discord/authorize",
          "POST",
          {},
          account.accessToken,
        )
      ).data.code,
      "DISCORD_NOT_CONFIGURED",
    );
  } finally {
    f.DB.close();
  }
});
test("OAuth state and PKCE bind identity to the correct Feel user and prevent replay", async () => {
  const f = setup(),
    originalFetch = globalThis.fetch;
  try {
    const account = await f.register("oauth_user");
    f.env.DISCORD_CLIENT_ID = "1234567890";
    f.env.DISCORD_CLIENT_SECRET = "fake-test-secret";
    let revoked = false;
    globalThis.fetch = async (url, options) => {
      if (String(url).endsWith("/oauth2/token")) {
        assert(options.body.get("code_verifier"));
        assert.equal(options.body.get("client_secret"), "fake-test-secret");
        return Response.json({ access_token: "discord-only-test-token" });
      }
      if (String(url).endsWith("/users/@me")) {
        assert.equal(
          options.headers.authorization,
          "Bearer discord-only-test-token",
        );
        return Response.json({
          id: "123456789012345678",
          username: "testdiscord",
          global_name: "Discord Test",
          avatar: "abc123",
        });
      }
      if (String(url).endsWith("/token/revoke")) {
        revoked = true;
        return new Response(null, { status: 200 });
      }
      throw new Error("Unexpected external request");
    };
    const start = await f.call(
      "/v1/me/connections/discord/authorize",
      "POST",
      {},
      account.accessToken,
    );
    const authorization = new URL(start.data.url);
    assert.equal(authorization.searchParams.get("scope"), "identify");
    assert.equal(
      authorization.searchParams.get("code_challenge_method"),
      "S256",
    );
    const state = authorization.searchParams.get("state");
    const linked = await f.call(
      `/v1/oauth/discord/callback?state=${state}&code=test-code`,
    );
    assert.equal(linked.status, 200);
    assert.equal(revoked, true);
    const status = await f.call(
      "/v1/me/connections/discord",
      "GET",
      undefined,
      account.accessToken,
    );
    assert.equal(status.data.profile.id, "123456789012345678");
    assert.equal(
      (await f.call(`/v1/oauth/discord/callback?state=${state}&code=test-code`))
        .data.code,
      "INVALID_OAUTH_STATE",
    );
    assert.equal(
      (
        await f.call(
          "/v1/me/connections/discord",
          "DELETE",
          undefined,
          account.accessToken,
        )
      ).status,
      204,
    );
  } finally {
    globalThis.fetch = originalFetch;
    f.DB.close();
  }
});

test("sessions are owner-scoped, current session is protected, revocation removes access and refresh", async () => {
  const f = setup();
  try {
    const owner = await f.register("session_owner"),
      other = await f.register("session_other");
    const second = (
      await f.call("/v1/auth/login", "POST", {
        email: "session_owner@example.test",
        password: "password-123",
      })
    ).data;
    const list = await f.call(
      "/v1/me/sessions",
      "GET",
      undefined,
      owner.accessToken,
    );
    assert.equal(list.status, 200);
    assert.equal(list.data.length, 2);
    assert.equal(list.data.filter((s) => s.current).length, 1);
    assert.ok(
      list.data.every((s) => !s.email && !s.access_hash && !s.refresh_hash),
    );
    const target = list.data.find((s) => !s.current),
      current = list.data.find((s) => s.current);
    assert.equal(
      (
        await f.call(
          `/v1/me/sessions/${current.id}`,
          "DELETE",
          undefined,
          owner.accessToken,
        )
      ).status,
      400,
    );
    await f.call(
      `/v1/me/sessions/${target.id}`,
      "DELETE",
      undefined,
      other.accessToken,
    );
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, second.accessToken)).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          `/v1/me/sessions/${target.id}`,
          "DELETE",
          undefined,
          owner.accessToken,
        )
      ).status,
      204,
    );
    assert.equal(
      (await f.call("/v1/me", "GET", undefined, second.accessToken)).status,
      401,
    );
    assert.equal(
      (
        await f.call("/v1/auth/refresh", "POST", {
          refreshToken: second.refreshToken,
        })
      ).status,
      401,
    );
  } finally {
    f.DB.close();
  }
});
test("profile appearance is sanitized and artwork previews can be served and deleted", async () => {
  const f = setup();
  try {
    const user = await f.register("style_user");
    const style = (
      await f.call(
        "/v1/users/me",
        "PATCH",
        {
          profileStyle: {
            nameEffect: "shimmer",
            decoration: "glow",
            accent: "#123abc",
            banner: "javascript:alert(1)",
          },
        },
        user.accessToken,
      )
    ).data.profileStyle;
    assert.deepEqual(style, {
      nameFont: "default",
      discordUsername: "",
      nameEffect: "shimmer",
      decoration: "glow",
      decorationUrl: "",
      accent: "#123abc",
      banner: "",
    });
    assert.equal(
      (
        await f.call(
          "/v1/me/artwork",
          "POST",
          { image: "data:image/svg+xml;base64,PHN2Zz4=" },
          user.accessToken,
        )
      ).status,
      400,
    );
    const image = "data:image/jpeg;base64,/9j/AA==",
      upload = await f.call(
        "/v1/me/artwork",
        "POST",
        { image },
        user.accessToken,
      );
    assert.equal(upload.status, 200);
    const path = new URL(upload.data.url).pathname;
    assert.equal((await f.call(path)).status, 200);
    await f.call("/v1/me/artwork", "DELETE", undefined, user.accessToken);
    assert.equal((await f.call(path)).status, 404);
  } finally {
    f.DB.close();
  }
});

test("nickname fonts and effects persist while invalid fonts and Discord handles stay bounded", async () => {
  const f = setup();
  try {
    const user = await f.register("name_style_user");
    const result = await f.call(
      "/v1/users/me",
      "PATCH",
      {
        profileStyle: {
          nameFont: "orbitron",
          nameEffect: "neon",
          discordUsername: "my.username",
        },
      },
      user.accessToken,
    );
    assert.equal(result.status, 200);
    const saved = (await f.call("/v1/me", "GET", undefined, user.accessToken))
      .data.profileStyle;
    assert.equal(saved.nameFont, "orbitron");
    assert.equal(saved.nameEffect, "neon");
    assert.equal(saved.discordUsername, "my.username");
    const invalid = await f.call(
      "/v1/users/me",
      "PATCH",
      {
        profileStyle: {
          nameFont: "url(javascript:bad)",
          nameEffect: "unknown",
          discordUsername: "x".repeat(500),
        },
      },
      user.accessToken,
    );
    assert.equal(invalid.data.profileStyle.nameFont, "default");
    assert.equal(invalid.data.profileStyle.nameEffect, "none");
    assert.equal(invalid.data.profileStyle.discordUsername.length, 32);
  } finally {
    f.DB.close();
  }
});

test("device location uses a clearly labeled timezone when geolocation was not recorded", async () => {
 const f=setup();try{const account=await f.register('location_user');const sessions=await f.call('/v1/me/sessions','GET',undefined,account.accessToken,{'x-client-timezone':'Africa/Cairo'});assert.equal(sessions.status,200);assert.equal(sessions.data.find(s=>s.current).location,'Africa/Cairo · time zone');}finally{f.DB.close();}
});
test("Discord decoration is restricted to the linked identity asset", async () => {
 const f=setup();try{const account=await f.register('decoration_user');const asset='https://cdn.discordapp.com/avatar-decoration-presets/a_owned_asset.png?size=240';await f.DB.prepare("INSERT INTO account_connections(user_id,provider,external_id,profile,linked_at) VALUES(?,'discord','123456789',?,?)").bind(account.user.id,JSON.stringify({decorationUrl:asset}),new Date().toISOString()).run();const result=await f.call('/v1/users/me','PATCH',{profileStyle:{decoration:'discord',decorationUrl:'https://other.invalid/image.png'}},account.accessToken);assert.equal(result.data.profileStyle.decorationUrl,asset);const other=await f.register('no_decoration');const denied=await f.call('/v1/users/me','PATCH',{profileStyle:{decoration:'discord',decorationUrl:asset}},other.accessToken);assert.equal(denied.data.profileStyle.decoration,'none');assert.equal(denied.data.profileStyle.decorationUrl,'');}finally{f.DB.close();}
});
