// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as desktop from "../../../desktop/electron/crypto";
import * as phone from "./signer";

const NONCE = "0011223344556677";

vi.mock("node:crypto", async (original) => {
  const actual = await original<{ default: object }>();
  const fixed = {
    ...actual.default,
    randomBytes: () => Buffer.from(NONCE, "hex"),
  };
  return { ...actual, ...fixed, default: fixed };
});

describe("phone signer", () => {
  beforeEach(() => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation((target: any) => {
      target.set(Uint8Array.from(Buffer.from(NONCE, "hex")));
      return target;
    });
  });

  it("signs exactly like the desktop app", async () => {
    const input = {
      method: "post",
      path: "/v1/playlists",
      body: JSON.stringify({ name: "Süße Lieder" }),
      timestamp: 1_760_000_000,
    };
    expect(await phone.signRequest(input)).toEqual(desktop.signRequest(input));
    expect(await phone.signMonitorRequest(input)).toEqual(
      desktop.signMonitorRequest(input),
    );
    expect(await phone.signCoverUrl("test-payload")).toBe(
      desktop.signCoverUrl("test-payload"),
    );
  });

  it("follows the server clock and ignores a broken date", () => {
    const ahead = Date.now() + 90_000;
    expect(phone.syncClock(ahead)).toBeGreaterThan(89_000);
    expect(phone.syncClock("not a date")).toBeGreaterThan(89_000);
    phone.syncClock(Date.now());
  });
});
