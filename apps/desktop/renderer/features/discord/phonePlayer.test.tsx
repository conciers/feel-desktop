// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  user: { id: "me" } as { id: string } | null,
}));
vi.mock("@/shared/api/auth-session", () => ({
  getAuthSession: () => (auth.user ? { user: auth.user } : null),
  getValidAccessToken: async () => "token",
}));
vi.mock("@/shared/api/baseUrl", () => ({ getApiBaseUrl: () => "https://api" }));

import {
  pickPhone,
  useShownPlayer,
  type ReportedPhone,
  type ShownPlayer,
} from "./phonePlayer";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const phone = (
  id: string,
  status: "playing" | "paused" | "idle",
  extra: Partial<ReportedPhone> = {},
): ReportedPhone => ({
  id,
  platform: "android",
  updatedAt: 0,
  ageMs: 1_000,
  state: {
    status,
    track: { id: `song-${id}`, title: "Song", artists: [{ name: "A" }] } as any,
    positionMs: 10_000,
    durationMs: 200_000,
  },
  ...extra,
});

describe("pickPhone", () => {
  it("takes a playing phone, no computers and nothing that went silent", () => {
    expect(pickPhone([phone("a", "playing")], null)?.id).toBe("a");
    expect(
      pickPhone([phone("pc", "playing", { platform: "win32" })], null),
    ).toBeNull();
    expect(
      pickPhone([phone("a", "playing", { ageMs: 40_000 })], null),
    ).toBeNull();
  });

  it("stays with the phone that was shown", () => {
    const both = [phone("a", "playing"), phone("b", "playing")];
    expect(pickPhone(both, "b")?.id).toBe("b");
    expect(pickPhone([phone("a", "paused")], "a")?.id).toBe("a");
    expect(pickPhone([phone("a", "paused")], null)).toBeNull();
    expect(pickPhone([phone("a", "idle")], "a")).toBeNull();
  });
});

describe("useShownPlayer", () => {
  let devices: ReportedPhone[] = [];
  let shown: ShownPlayer;
  let root: Root;
  const request = vi.fn(async () => ({
    ok: true,
    json: async () => ({ devices }),
  }));
  const own = (status: ShownPlayer["status"]): ShownPlayer => ({
    status,
    currentTrack: { id: "own" } as any,
    positionMs: 5,
    durationMs: 9,
  });
  function View(props: { player: ShownPlayer; enabled: boolean }) {
    shown = useShownPlayer(props.player, props.enabled);
    return null;
  }
  const render = (player: ShownPlayer, enabled = true) =>
    act(async () => root.render(<View player={player} enabled={enabled} />));
  const pass = (ms: number) =>
    act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  beforeEach(() => {
    vi.useFakeTimers();
    request.mockClear();
    vi.stubGlobal("fetch", request);
    (window as any).feelElectron = { discordUpdateState: vi.fn() };
    auth.user = { id: "me" };
    devices = [phone("a", "playing")];
    root = createRoot(document.createElement("div"));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the phone's song while this computer is quiet", async () => {
    await render(own("paused"));
    expect(shown.currentTrack?.id).toBe("own");
    await pass(1_100);
    expect(shown.currentTrack?.id).toBe("song-a");
    expect(shown.status).toBe("playing");
    expect(shown.positionMs).toBeGreaterThanOrEqual(11_000);
    expect(shown.positionMs).toBeLessThan(12_000);

    devices = [phone("a", "paused")];
    await pass(4_100);
    expect(shown.status).toBe("paused");
    devices = [];
    await pass(6_100);
    expect(shown.currentTrack?.id).toBe("own");
  });

  it("goes back to this computer as soon as it plays, and stops asking", async () => {
    await render(own("idle"));
    await pass(1_100);
    await render(own("playing"));
    expect(shown.currentTrack?.id).toBe("own");
    request.mockClear();
    await pass(60_000);
    expect(request).not.toHaveBeenCalled();
  });

  it("asks nothing with rich presence off or signed out", async () => {
    await render(own("idle"), false);
    await pass(30_000);
    auth.user = null;
    await render(own("idle"), true);
    await pass(30_000);
    expect(request).not.toHaveBeenCalled();
    expect(shown.currentTrack?.id).toBe("own");
  });

  it("forgets the phone when the account changes, not when tokens do", async () => {
    await render(own("idle"));
    await pass(1_100);
    await act(async () => void window.dispatchEvent(new Event("auth:changed")));
    expect(shown.currentTrack?.id).toBe("song-a");
    auth.user = null;
    await act(async () => void window.dispatchEvent(new Event("auth:changed")));
    expect(shown.currentTrack?.id).toBe("own");
  });

  it("drops a phone nobody can be asked about any more", async () => {
    await render(own("idle"));
    await pass(1_100);
    request.mockRejectedValue(new Error("offline"));
    await pass(20_000);
    expect(shown.currentTrack?.id).toBe("song-a");
    await pass(20_000);
    expect(shown.currentTrack?.id).toBe("own");
    request.mockImplementation(async () => ({
      ok: true,
      json: async () => ({ devices }),
    }));
  });
});
