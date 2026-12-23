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

describe("choosing the computer to control", () => {
  it("follows the computer that plays", () => {
    const list = [device("idle", "idle"), device("studio", "playing")];
    expect(pickTarget("auto", list, null, false)?.id).toBe("studio");
  });

  it("stays on this phone while it plays itself, or when asked to", () => {
    const list = [device("studio", "playing")];
    expect(pickTarget("auto", list, null, true)).toBeNull();
    expect(pickTarget("phone", list, "studio", false)).toBeNull();
  });

  it("keeps a computer that was just paused, but not a paused one it never followed", () => {
    const list = [device("studio", "paused")];
    expect(pickTarget("auto", list, "studio", false)?.id).toBe("studio");
    expect(pickTarget("auto", list, null, false)).toBeNull();
  });

  it("moves on when another computer starts instead", () => {
    const list = [device("studio", "paused"), device("laptop", "playing")];
    expect(pickTarget("auto", list, "studio", false)?.id).toBe("laptop");
  });

  it("ignores other phones and computers that went silent", () => {
    const list = [
      device("pixel", "playing", { platform: "android" }),
      device("gone", "playing", { online: false }),
    ];
    expect(pickTarget("auto", list, null, false)).toBeNull();
  });

  it("notices when a computer stops reporting", () => {
    const at = (updatedAt: number) => [
      device("tower", "playing", { updatedAt }),
    ];
    expect(markOnline(at(1), 0)[0]!.online).toBe(true);
    expect(markOnline(at(1), 10_000)[0]!.online).toBe(true);
    expect(markOnline(at(1), 20_000)[0]!.online).toBe(false);
    expect(markOnline(at(2), 21_000)[0]!.online).toBe(true);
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
