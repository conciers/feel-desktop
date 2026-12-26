// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { markOnline, pickTarget } from "./connectStore";
import { queueWindow } from "./remoteEngine";
import type { ConnectDevice } from "./types";

const device = (
  id: string,
  status: "playing" | "paused" | "idle",
  over: Partial<ConnectDevice> = {},
): ConnectDevice => ({
  id,
  name: id,
  platform: "win32",
  updatedAt: 1,
  online: true,
  state: { status, track: status === "idle" ? null : { id: "t" } },
  ...over,
});

describe("choosing the device to control", () => {
  it("follows the device that plays", () => {
    const list = [device("idle", "idle"), device("studio", "playing")];
    expect(pickTarget("auto", list, null, false)?.id).toBe("studio");
  });

  it("stays here while this computer plays, or when asked to", () => {
    const list = [device("studio", "playing")];
    expect(pickTarget("auto", list, null, true)).toBeNull();
    expect(pickTarget("here", list, "studio", false)).toBeNull();
  });

  it("keeps a device that was just paused, for a while", () => {
    const list = [device("studio", "paused")];
    expect(pickTarget("auto", list, "studio", false)?.id).toBe("studio");
    expect(pickTarget("auto", list, "studio", false, 121_000)).toBeNull();
    // picked by hand it stays, a paused one that was never followed does not
    expect(pickTarget("studio", list, "studio", false, 121_000)?.id).toBe(
      "studio",
    );
    expect(pickTarget("auto", list, null, false)).toBeNull();
  });

  it("moves on when another device starts instead", () => {
    const list = [device("studio", "paused"), device("laptop", "playing")];
    expect(pickTarget("auto", list, "studio", false)?.id).toBe("laptop");
  });

  it("takes phones as well, but nothing that went silent", () => {
    const pixel = device("pixel", "playing", { platform: "android" });
    expect(pickTarget("auto", [pixel], null, false)?.id).toBe("pixel");
    const gone = [device("gone", "playing", { online: false })];
    expect(pickTarget("auto", gone, null, false)).toBeNull();
    expect(pickTarget("gone", gone, "gone", false)).toBeNull();
  });

  it("notices when a device stops reporting", () => {
    const online = (ageMs: number) =>
      markOnline([device("tower", "playing", { ageMs })], 0)[0]!.online;
    expect(online(0)).toBe(true);
    expect(online(16_000)).toBe(true);
    expect(online(30_000)).toBe(false);
  });
});

describe("queueWindow", () => {
  const queue = Array.from({ length: 250 }, (_, id) => ({
    id: String(id),
  })) as never[];

  it("sends at most 100 songs, always with the picked one", () => {
    for (const index of [0, 5, 120, 249]) {
      const window = queueWindow(queue, index) as Array<{ id: string }>;
      expect(window).toHaveLength(100);
      expect(window.some((track) => track.id === String(index))).toBe(true);
    }
  });

  it("keeps a short queue as it is", () => {
    expect(queueWindow(queue.slice(0, 3), 2)).toHaveLength(3);
  });
});
