import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { createDatabase } from "../scripts/database.mjs";
const state = {
  status: "playing",
  positionMs: 1000,
  durationMs: 180000,
  volume: 0.6,
  track: {
    id: "yt:test-video",
    title: "Song",
    artists: [{ name: "Artist" }],
    durationMs: 180000,
  },
  queue: [],
};
function fixture() {
  const DB = createDatabase(),
    env = {
      DB,
      PASSWORD_PEPPER: "connect-tests-only",
      LOCAL_CLIENT_IP: "connect-tests",
    };
  return {
    DB,
    async call(path, method = "GET", data, access) {
      const r = await worker.fetch(
        new Request("https://api.test" + path, {
          method,
          headers: {
            "content-type": "application/json",
            ...(access ? { authorization: "Bearer " + access } : {}),
          },
          ...(data ? { body: JSON.stringify(data) } : {}),
        }),
        env,
      );
      return {
        status: r.status,
        data: r.status === 204 ? null : await r.json(),
      };
    },
    async account(name) {
      const r = await this.call("/v1/auth/register", "POST", {
        email: name + "@example.test",
        username: name,
        password: "Correct test password!",
      });
      assert.equal(r.status, 201);
      return r.data;
    },
  };
}
test("device list, delivery, acknowledgement, deduplication, and state are scoped to the account", async () => {
  const f = fixture();
  try {
    const a = await f.account("connect_a"),
      b = await f.account("connect_b");
    assert.equal((await f.call("/v1/connect/devices")).status, 401);
    assert.equal(
      (
        await f.call(
          "/v1/connect/sync",
          "POST",
          { deviceId: "pc", name: "Music PC", platform: "win32", state },
          a.accessToken,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("/v1/connect/devices", "GET", null, a.accessToken)).data
        .devices[0].state.track.title,
      "Song",
    );
    assert.deepEqual(
      (await f.call("/v1/connect/devices", "GET", null, b.accessToken)).data
        .devices,
      [],
    );
    const input = { requestId: "request-1", command: { type: "pause" } };
    assert.equal(
      (
        await f.call(
          "/v1/connect/devices/pc/commands",
          "POST",
          input,
          b.accessToken,
        )
      ).status,
      404,
    );
    const command = await f.call(
      "/v1/connect/devices/pc/commands",
      "POST",
      input,
      a.accessToken,
    );
    assert.equal(command.status, 202);
    assert.equal(
      (
        await f.call(
          "/v1/connect/devices/pc/commands",
          "POST",
          input,
          a.accessToken,
        )
      ).data.id,
      command.data.id,
    );
    assert.equal(
      (
        await f.call(
          "/v1/connect/devices/pc/commands",
          "POST",
          { ...input, command: { type: "next" } },
          a.accessToken,
        )
      ).status,
      409,
    );
    const poll = await f.call(
      "/v1/connect/sync",
      "POST",
      { deviceId: "pc", name: "Music PC", platform: "win32", state },
      a.accessToken,
    );
    assert.equal(poll.data.commands.length, 1);
    assert.equal(poll.data.commands[0].type, "pause");
    assert.equal(
      (
        await f.call(
          "/v1/connect/commands/" + command.data.id,
          "GET",
          null,
          b.accessToken,
        )
      ).status,
      404,
    );
    await f.call(
      "/v1/connect/sync",
      "POST",
      {
        deviceId: "other",
        name: "Other PC",
        platform: "win32",
        state,
        acknowledge: [{ id: command.data.id, ok: true }],
      },
      a.accessToken,
    );
    assert.equal(
      (
        await f.call(
          "/v1/connect/commands/" + command.data.id,
          "GET",
          null,
          a.accessToken,
        )
      ).data.status,
      "pending",
    );
    await f.call(
      "/v1/connect/sync",
      "POST",
      {
        deviceId: "pc",
        name: "Music PC",
        platform: "win32",
        state,
        acknowledge: [{ id: command.data.id, ok: true }],
      },
      a.accessToken,
    );
    assert.equal(
      (
        await f.call(
          "/v1/connect/commands/" + command.data.id,
          "GET",
          null,
          a.accessToken,
        )
      ).data.status,
      "acknowledged",
    );
    assert.equal(
      (
        await f.call(
          "/v1/connect/sync",
          "POST",
          { deviceId: "pc", name: "Music PC", platform: "win32", state },
          a.accessToken,
        )
      ).data.commands.length,
      0,
    );
  } finally {
    f.DB.close();
  }
});
test("commands are validated and expire instead of replaying after a device returns", async () => {
  const f = fixture();
  try {
    const a = await f.account("connect_expiry");
    await f.call(
      "/v1/connect/sync",
      "POST",
      { deviceId: "pc", name: "PC", platform: "win32", state },
      a.accessToken,
    );
    for (const command of [
      { type: "setVolume", payload: { volume: 5 } },
      { type: "seek", payload: { positionMs: -1 } },
      { type: "shell", payload: { code: "test" } },
      {
        type: "playTrack",
        payload: { track: { id: "local:file", title: "Local", artists: [] } },
      },
    ])
      assert.equal(
        (
          await f.call(
            "/v1/connect/devices/pc/commands",
            "POST",
            { requestId: crypto.randomUUID(), command },
            a.accessToken,
          )
        ).status,
        400,
      );
    const r = await f.call(
      "/v1/connect/devices/pc/commands",
      "POST",
      { requestId: "expires", command: { type: "next" } },
      a.accessToken,
    );
    f.DB.prepare("UPDATE connect_commands SET expires_at=? WHERE id=?")
      .bind(Date.now() - 1, r.data.id)
      .run();
    assert.equal(
      (
        await f.call(
          "/v1/connect/sync",
          "POST",
          { deviceId: "pc", name: "PC", platform: "win32", state },
          a.accessToken,
        )
      ).data.commands.length,
      0,
    );
    assert.equal(
      (
        await f.call(
          "/v1/connect/commands/" + r.data.id,
          "GET",
          null,
          a.accessToken,
        )
      ).data.status,
      "expired",
    );
    f.DB.prepare("UPDATE connect_devices SET updated_at=?")
      .bind(Date.now() - 31000)
      .run();
    assert.equal(
      (
        await f.call(
          "/v1/connect/devices/pc/commands",
          "POST",
          { requestId: "offline", command: { type: "pause" } },
          a.accessToken,
        )
      ).status,
      404,
    );
  } finally {
    f.DB.close();
  }
});
