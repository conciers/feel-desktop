import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = mkdtempSync(join(tmpdir(), "feel-api-"));
process.env.TURSO_DATABASE_URL = `file:${join(folder, "feel.sqlite")}`;
test.after(() => rmSync(folder, { recursive: true, force: true }));

const migrate = () =>
  spawnSync(process.execPath, ["vercel/scripts/migrate.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });

test("the Vercel entry serves accounts from a migrated database", async () => {
  const first = migrate();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /0006_direct_messages/);
  assert.match(migrate().stdout, /up to date/);

  const { default: handler } = await import("../vercel/api/index.mjs");
  const server = http.createServer(handler);
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method, body, token, extra = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extra,
      },
      body: body && JSON.stringify(body),
    });
    return {
      status: response.status,
      data: response.status === 204 ? null : await response.json(),
    };
  };
  try {
    assert.equal((await call("/health", "GET")).data.status, "ok");
    assert.equal((await call("/v1/me", "GET")).status, 401);
    const password = "a-long-test-password";
    const made = await call("/v1/auth/register", "POST", {
      email: "phone@example.test",
      username: "phone_user",
      displayName: "Phone",
      password,
    });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const token = made.data.accessToken;
    const login = (value, extra) =>
      call(
        "/v1/auth/login",
        "POST",
        { email: "phone@example.test", password: value },
        undefined,
        extra,
      );
    assert.equal((await login(password)).status, 200);
    assert.equal((await login("wrong-password")).status, 401);

    // a caller cannot dodge the limits by naming another address
    const answers = [];
    for (let i = 0; i < 40; i++)
      answers.push(
        (await login("wrong-password", { "cf-connecting-ip": `10.0.0.${i}` }))
          .status,
      );
    assert.ok(answers.includes(429), answers.join());

    const list = await call("/v1/me/playlists", "POST", { title: "A" }, token);
    assert.equal(list.status, 201);
    assert.equal((await call("/v1/me", "DELETE", { password }, token)).status, 204);
    assert.equal((await call("/v1/me", "GET", undefined, token)).status, 401);
  } finally {
    server.close();
  }
});
