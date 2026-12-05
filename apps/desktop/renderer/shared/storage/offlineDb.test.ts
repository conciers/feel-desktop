import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import type { OfflinePlaylist } from "./offlineDb";

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
});
const playlist = (
  owner: string,
  id: string,
  tracks: string[],
): OfflinePlaylist => ({
  key: `${owner}:${id}`,
  ownerId: owner,
  id,
  title: id,
  coverUrl: "",
  coverUrls: [],
  tracks: tracks.map(
    (id) =>
      ({
        id,
        title: id,
        artists: "Artist",
        durationMs: 1000,
        coverUrl: "",
        playCount: 0,
      }) as OfflinePlaylist["tracks"][number],
  ),
  completedIds: tracks,
  failedIds: [],
  updatedAt: new Date().toISOString(),
});
describe("persistent playlist downloads", () => {
  it("survives a reopened module and stays isolated by account", async () => {
    let { offlineDb } = await import("./offlineDb");
    await offlineDb.putPlaylist(playlist("alice", "p", ["song"]));
    await offlineDb.putAudio({
      trackId: "song",
      blob: new Blob(["audio"]),
      mimeType: "audio/mpeg",
      byteSize: 5,
      savedAt: 1,
    });
    vi.resetModules();
    ({ offlineDb } = await import("./offlineDb"));
    expect((await offlineDb.listPlaylists("alice"))[0].completedIds).toEqual([
      "song",
    ]);
    expect(await offlineDb.listPlaylists("bob")).toEqual([]);
    expect((await offlineDb.getAudio("song"))?.byteSize).toBe(5);
  });
  it("keeps shared files until the last playlist is removed", async () => {
    const { offlineDb } = await import("./offlineDb");
    await offlineDb.putPlaylist(playlist("alice", "one", ["shared", "unique"]));
    await offlineDb.putPlaylist(playlist("alice", "two", ["shared"]));
    for (const id of ["shared", "unique"])
      await offlineDb.putAudio({
        trackId: id,
        blob: new Blob([id]),
        mimeType: "audio/mpeg",
        byteSize: 4,
        savedAt: 1,
      });
    await offlineDb.removePlaylist("alice", "one");
    expect(await offlineDb.getAudio("unique")).toBeNull();
    expect(await offlineDb.getAudio("shared")).not.toBeNull();
    await offlineDb.removePlaylist("alice", "two");
    expect(await offlineDb.getAudio("shared")).toBeNull();
  });
  it("does not report a transaction that aborts as saved", async () => {
    const { offlineDb } = await import("./offlineDb");
    await expect(
      offlineDb.putPlaylist({
        ...playlist("alice", "p", []),
        tracks: [(() => {}) as never],
      }),
    ).rejects.toThrow();
    expect(await offlineDb.getPlaylist("alice", "p")).toBeNull();
  });
});
