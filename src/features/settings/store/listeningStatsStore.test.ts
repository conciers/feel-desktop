import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const mocked = vi.hoisted(() => ({
  player: {
    status: "playing",
    currentTrack: { id: "track", title: "Song", artists: "Artist" },
  },
  account: { user: { id: "one" } },
}));
vi.mock("@/features/player/store/playerStore", () => ({
  usePlayerStore: { getState: () => ({ ...mocked.player }) },
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: { getState: () => mocked.account },
}));
import { startListeningStats, useListeningStats } from "./listeningStatsStore";

describe("on-device listening statistics", () => {
  let stop: (() => void) | undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    useListeningStats.setState({ accounts: {} });
    mocked.player.status = "playing";
    mocked.account.user.id = "one";
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
  });
  it("counts actual playback and qualifies one listen at 30 seconds", () => {
    stop = startListeningStats();
    vi.advanceTimersByTime(35000);
    expect(useListeningStats.getState().accounts.one.track).toMatchObject({
      listens: 1,
      seconds: 35,
    });
    mocked.player.status = "paused";
    vi.advanceTimersByTime(30000);
    expect(useListeningStats.getState().accounts.one.track.seconds).toBe(35);
  });
  it("keeps accounts separate and does not attribute the account-switch interval", () => {
    stop = startListeningStats();
    vi.advanceTimersByTime(10000);
    mocked.account.user.id = "two";
    vi.advanceTimersByTime(10000);
    expect(useListeningStats.getState().accounts.one.track.seconds).toBe(10);
    expect(useListeningStats.getState().accounts.two.track.seconds).toBe(5);
  });
  it("stops collecting after its owner unmounts", () => {
    stop = startListeningStats();
    vi.advanceTimersByTime(5000);
    stop();
    vi.advanceTimersByTime(60000);
    expect(useListeningStats.getState().accounts.one.track.seconds).toBe(5);
  });
});
