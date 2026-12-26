import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: { user: { id: "account-a" }, accessToken: "token" } as any,
  engine: {
    pause: vi.fn(),
    resume: vi.fn(),
    skipNext: vi.fn(),
    skipPrevious: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    setPlaybackRate: vi.fn(),
    setPitchSemitones: vi.fn(),
    setRepeat: vi.fn(),
    setShuffle: vi.fn(),
    setIsEqEnabled: vi.fn(),
    setEqGains: vi.fn(),
    playTrack: vi.fn().mockResolvedValue(undefined),
    addToQueue: vi.fn(),
    playNext: vi.fn(),
    removeFromQueue: vi.fn(),
    clearQueue: vi.fn(),
  },
  fetch: vi.fn(),
  subscribe: vi.fn(() => () => {}),
}));
vi.mock("@/shared/api/auth-session", () => ({
  getAuthSession: () => mocks.session,
  getValidAccessToken: async () => "token",
}));
vi.mock("@/shared/api/track", () => ({ toClientTrack: (t: unknown) => t }));
vi.mock("@/shared/api/baseUrl", () => ({
  getApiBaseUrl: () => "https://api.example.test",
}));
vi.mock("@/features/player/engine/playerEngine", () => ({
  playerEngine: mocks.engine,
  thisDevicePlayer: mocks.engine,
}));
vi.mock("@/features/player/store/playerStore", () => ({
  usePlayerStore: {
    subscribe: mocks.subscribe,
    getState: () => ({
      status: "playing",
      currentTrack: null,
      queue: [],
      positionMs: 500,
      durationMs: 1000,
      volume: 0.5,
      playbackRate: 1,
      pitchSemitones: 0,
      repeat: "off",
      shuffle: false,
    }),
  },
}));
import {
  DesktopConnect,
  executeRemoteCommand,
  nextSyncDelay,
  remoteTrackSnapshot,
} from "./desktopConnect";
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.session = { user: { id: "account-a" }, accessToken: "token" };
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("executes next at most once when delivery is repeated after an ACK failure", async () => {
  mocks.fetch.mockImplementation(async () => ({
    ok: true,
    json: async () => ({ commands: [{ id: 42, type: "next", payload: {} }] }),
  }));
  const client = new DesktopConnect();
  client.start();
  await vi.waitFor(() =>
    expect(mocks.engine.skipNext).toHaveBeenCalledTimes(1),
  );
  await client.tick();
  client.stop();
  expect(mocks.engine.skipNext).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem("feel_connect_seen_account-a")).toContain("42");
});
it("does not execute a command if the account changed while polling", async () => {
  mocks.fetch.mockImplementation(async () => ({
    ok: true,
    json: async () => {
      mocks.session = { user: { id: "account-b" } };
      return { commands: [{ id: 52, type: "pause", payload: {} }] };
    },
  }));
  const client = new DesktopConnect();
  client.start();
  await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 10));
  client.stop();
  expect(mocks.engine.pause).not.toHaveBeenCalled();
});
it("maps absolute controls to the player instead of replaying a toggle", async () => {
  await executeRemoteCommand({ id: 1, type: "pause", payload: {} });
  await executeRemoteCommand({
    id: 2,
    type: "setVolume",
    payload: { volume: 0.25 },
  });
  await executeRemoteCommand({
    id: 3,
    type: "seek",
    payload: { positionMs: 12000 },
  });
  expect(mocks.engine.pause).toHaveBeenCalledOnce();
  expect(mocks.engine.setVolume).toHaveBeenCalledWith(0.25);
  expect(mocks.engine.seek).toHaveBeenCalledWith(12000);
});
it("serializes track metadata without leaking local artwork files", () => {
  const snapshot = remoteTrackSnapshot({
    id: "yt:123",
    title: "Song",
    artists: "Artist",
    durationMs: 1000,
    coverUrl: "file:///private/image.png",
    playCount: 0,
  });
  expect(snapshot.artists).toEqual([{ name: "Artist" }]);
  expect(snapshot).not.toHaveProperty("cover");
});
it("checks in as often as the server asks, within limits", () => {
  expect(nextSyncDelay(15_000)).toBe(15_000);
  expect(nextSyncDelay(0)).toBe(1_000);
  expect(nextSyncDelay(3_600_000)).toBe(20_000);
  expect(nextSyncDelay(undefined)).toBe(1_500);
});
it("checks in more often while another device is around", async () => {
  vi.useFakeTimers();
  try {
    mocks.subscribe.mockImplementation((() => () => {}) as any);
    mocks.fetch.mockImplementation(async () => ({
      ok: true,
      json: async () => ({ commands: [], nextSyncMs: 15_000 }),
    }));
    const client = new DesktopConnect();
    client.start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    client.meet([{ id: client.id }, { id: "phone", ageMs: 40_000 }]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    client.meet([{ id: client.id }, { id: "phone", ageMs: 2_000 }]);
    await vi.advanceTimersByTimeAsync(7_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(4);
    client.stop();
  } finally {
    vi.useRealTimers();
  }
});
it("waits for the suggested time, but reports a new song right away", async () => {
  vi.useFakeTimers();
  try {
    let notify: any;
    mocks.subscribe.mockImplementation(((listener: any) => {
      notify = listener;
      return () => {};
    }) as any);
    mocks.fetch.mockImplementation(async () => ({
      ok: true,
      json: async () => ({ commands: [], nextSyncMs: 15_000 }),
    }));
    const client = new DesktopConnect();
    client.start();
    await vi.advanceTimersByTimeAsync(14_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    notify(
      { status: "playing", currentTrack: { id: "b" } },
      { status: "playing", currentTrack: { id: "a" } },
    );
    await vi.advanceTimersByTimeAsync(500);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    client.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});
