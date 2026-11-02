import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { createDatabase } from "../scripts/database.mjs";
test("credential edits require the current password, preserve the current session, revoke others and change login", async () => {
  const DB = createDatabase(),
    env = {
      DB,
      PASSWORD_PEPPER: "test-only",
      LOCAL_CLIENT_IP: "credentials-test",
    };
  async function call(path, method = "POST", data, token) {
    const r = await worker.fetch(
      new Request("http://localhost" + path, {
        method,
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
        ...(data ? { body: JSON.stringify(data) } : {}),
      }),
      env,
      { waitUntil: (p) => p.catch(() => {}) },
    );
    return { status: r.status, data: r.status === 204 ? null : await r.json() };
  }
  try {
    const input = {
      email: "before@example.test",
      username: "edit_user",
      displayName: "Edit test",
      password: "original-password",
    };
    const account = await call("/v1/auth/register", "POST", input);
    assert.equal(account.status, 201);
    const token = account.data.accessToken;
    const second = await call("/v1/auth/login", "POST", {
      email: input.email,
      password: input.password,
    });
    const another = await call("/v1/auth/register", "POST", {
      ...input,
      email: "taken@example.test",
      username: "other_user",
    });
    assert.equal(another.status, 201);
    let r = await call(
      "/v1/me/credentials",
      "PATCH",
      { currentPassword: "wrong-password", email: "after@example.test" },
      token,
    );
    assert.equal(r.status, 403);
    r = await call(
      "/v1/me/credentials",
      "PATCH",
      {
        currentPassword: input.password,
        email: "taken@example.test",
        newPassword: "must-not-be-applied",
      },
      token,
    );
    assert.equal(r.status, 409);
    r = await call("/v1/auth/login", "POST", {
      email: input.email,
      password: input.password,
    });
    assert.equal(r.status, 200);
    r = await call(
      "/v1/me/credentials",
      "PATCH",
      { currentPassword: input.password, newPassword: "short" },
      token,
    );
    assert.equal(r.status, 400);
    r = await call(
      "/v1/me/credentials",
      "PATCH",
      { currentPassword: input.password, email: "after@example.test" },
      token,
    );
    assert.equal(r.status, 200);
    assert.equal(r.data.user.email, "after@example.test");
    assert.ok(!JSON.stringify(r.data).includes("password_hash"));
    assert.equal(
      (await call("/v1/me", "GET", null, second.data.accessToken)).status,
      401,
    );
    assert.equal((await call("/v1/me", "GET", null, token)).status, 200);
    assert.equal(
      (
        await call("/v1/auth/login", "POST", {
          email: input.email,
          password: input.password,
        })
      ).status,
      401,
    );
    r = await call(
      "/v1/me/credentials",
      "PATCH",
      { currentPassword: input.password, newPassword: "replacement-password" },
      token,
    );
    assert.equal(r.status, 200);
    assert.equal(
      (
        await call("/v1/auth/login", "POST", {
          email: "after@example.test",
          password: input.password,
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await call("/v1/auth/login", "POST", {
          email: "after@example.test",
          password: "replacement-password",
        })
      ).status,
      200,
    );
    assert.equal((await call("/v1/me", "GET", null, token)).status, 200);
    assert.equal(
      (
        await call(
          "/v1/me/credentials",
          "PATCH",
          { currentPassword: "replacement-password", email: "no@example.test" },
          another.data.accessToken,
        )
      ).status,
      403,
    );
  } finally {
    DB.close();
  }
});
