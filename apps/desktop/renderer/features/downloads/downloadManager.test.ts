import { beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { Blob as NodeBlob } from "node:buffer";
import type { OfflinePlaylist } from "@/shared/storage/offlineDb";
const mocks = vi.hoisted(() => ({ resolve: vi.fn(), cache: vi.fn() }));
vi.mock("@/features/player/engine/streamResolver", () => ({
  resolvePlaybackStream: mocks.resolve,
}));
vi.mock("@/shared/storage", () => ({ feelDb: { getAudio: mocks.cache } }));
vi.mock("@/shared/youtube", () => ({ downloadAudioBytes: vi.fn() }));
vi.mock("@/shared/media/local", () => ({ isLocalTrackId: () => false }));
const input = (): Omit<
  OfflinePlaylist,
  "completedIds" | "failedIds" | "updatedAt"
> => ({
  key: "u:p",
  ownerId: "u",
  id: "p",
  title: "Playlist",
  coverUrl: "",
  coverUrls: [],
  tracks: ["one", "two"].map((id) => ({
    id,
    title: id,
    artists: "Artist",
    coverUrl: "",
    durationMs: 1000,
    playCount: 0,
  })),
});
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("Blob", NodeBlob);
  mocks.cache.mockResolvedValue(null);
});
const audio = () =>
  new NodeBlob(
    [new Uint8Array([0x49, 0x44, 0x33, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0])],
    { type: "audio/mpeg" },
  );
it("persists playable files and skips downloading them again", async () => {
  mocks.resolve.mockImplementation(async () => ({ blob: audio() }));
  const { downloadPlaylist, useDownloads } = await import("./downloadManager");
  const { offlineDb } = await import("@/shared/storage/offlineDb");
  await downloadPlaylist(input());
  expect(useDownloads.getState().jobs["u:p"].status).toBe("done");
  expect((await offlineDb.getPlaylist("u", "p"))?.completedIds).toEqual([
    "one",
    "two",
  ]);
  expect((await offlineDb.getAudio("one"))?.blob.size).toBeGreaterThan(0);
  await downloadPlaylist(input());
  expect(mocks.resolve).toHaveBeenCalledTimes(2);
});
it("reports incomplete downloads and retries only missing tracks", async () => {
  mocks.resolve
    .mockResolvedValueOnce({ blob: audio() })
    .mockRejectedValueOnce(new Error("Provider unavailable"));
  const { downloadPlaylist, useDownloads } = await import("./downloadManager");
  const { offlineDb } = await import("@/shared/storage/offlineDb");
  await downloadPlaylist(input());
  expect(useDownloads.getState().jobs["u:p"].status).toBe("error");
  expect((await offlineDb.getPlaylist("u", "p"))?.failedIds).toEqual(["two"]);
  mocks.resolve.mockResolvedValue({ blob: audio() });
  await downloadPlaylist(input());
  expect(mocks.resolve).toHaveBeenCalledTimes(3);
  expect(useDownloads.getState().jobs["u:p"].completed).toBe(2);
});
it("cancels without marking an unfinished track as downloaded", async () => {
  let started!: () => void;
  const ready = new Promise<void>((r) => {
    started = r;
  });
  mocks.resolve.mockImplementation(
    (_track, signal: AbortSignal) =>
      new Promise((_resolve, reject) => {
        started();
        signal.addEventListener(
          "abort",
          () => reject(new DOMException("Cancelled", "AbortError")),
          { once: true },
        );
      }),
  );
  const { downloadPlaylist, cancelPlaylistDownload, useDownloads } =
    await import("./downloadManager");
  const { offlineDb } = await import("@/shared/storage/offlineDb");
  const pending = downloadPlaylist(input());
  await ready;
  cancelPlaylistDownload("u:p");
  await pending;
  expect(useDownloads.getState().jobs["u:p"].status).toBe("cancelled");
  expect((await offlineDb.getPlaylist("u", "p"))?.completedIds).toEqual([]);
});
it("Downloads aggregates only playable completed files for the current account", async () => {
  const { offlineDb, downloadedTracks } =
    await import("@/shared/storage/offlineDb");
  const base = input();
  await offlineDb.putAudio({
    trackId: "one",
    blob: audio() as unknown as Blob,
    mimeType: "audio/mpeg",
    byteSize: 16,
    savedAt: Date.now(),
  });
  await offlineDb.putPlaylist({
    ...base,
    completedIds: ["one"],
    failedIds: ["two"],
    updatedAt: new Date().toISOString(),
  });
  await offlineDb.putPlaylist({
    ...base,
    key: "u:p2",
    id: "p2",
    completedIds: ["one", "two"],
    failedIds: [],
    updatedAt: new Date().toISOString(),
  });
  await offlineDb.putPlaylist({
    ...base,
    key: "other:p",
    ownerId: "other",
    completedIds: ["two"],
    failedIds: [],
    updatedAt: new Date().toISOString(),
  });
  expect((await downloadedTracks("u")).map((t) => t.id)).toEqual(["one"]);
  expect(await downloadedTracks("unrelated")).toEqual([]);
});
