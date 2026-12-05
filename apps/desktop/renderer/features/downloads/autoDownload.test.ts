import { it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  listener: null as any,
  enabled: true,
  manifest: null as any,
  download: vi.fn(),
}));
vi.mock("@/features/player/store/playerStore", () => ({
  usePlayerStore: {
    subscribe: (callback: any) => {
      mocks.listener = callback;
    },
  },
}));
vi.mock("@/features/settings/store/personalizationStore", () => ({
  usePersonalization: { getState: () => ({ autoDownload: mocks.enabled }) },
}));
vi.mock("@/shared/api/auth-session", () => ({
  getAuthSession: () => ({ user: { id: "owner" } }),
}));
vi.mock("@/shared/storage/offlineDb", () => ({
  offlineDb: {
    key: (u: string, id: string) => u + ":" + id,
    getPlaylist: async () => mocks.manifest,
    getAudio: async () => ({ blob: new Blob() }),
  },
}));
vi.mock("./downloadManager", () => ({ downloadPlaylist: mocks.download }));
it("serializes rapid track changes without losing earlier auto-downloads and honors the toggle", async () => {
  let release!: () => void;
  const first = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.download.mockImplementation(async (input) => {
    if (!mocks.manifest) await first;
    mocks.manifest = {
      ...input,
      completedIds: input.tracks.map((t: any) => t.id),
    };
  });
  const { initAutoDownload } = await import("./autoDownload");
  initAutoDownload();
  const state = (id: string, positionMs = 4000) => ({
    currentTrack: { id, title: id, artists: "Artist" },
    status: "playing",
    positionMs,
  });
  mocks.listener(state("one", 1000));
  expect(mocks.download).not.toHaveBeenCalled();
  mocks.listener(state("one"));
  await vi.waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
  mocks.listener(state("two"));
  mocks.listener(state("two"));
  release();
  await vi.waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(2));
  expect(mocks.download.mock.calls[1][0].tracks.map((t: any) => t.id)).toEqual([
    "one",
    "two",
  ]);
  mocks.enabled = false;
  mocks.listener(state("three"));
  await Promise.resolve();
  expect(mocks.download).toHaveBeenCalledTimes(2);
});
