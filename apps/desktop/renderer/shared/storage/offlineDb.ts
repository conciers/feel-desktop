import type { Track } from "@/shared/types";
export interface OfflinePlaylist {
  key: string;
  ownerId: string;
  id: string;
  title: string;
  description?: string;
  coverUrl: string;
  coverUrls: string[];
  tracks: Track[];
  completedIds: string[];
  failedIds: string[];
  updatedAt: string;
}
export interface OfflineAudio {
  trackId: string;
  blob: Blob;
  mimeType: string;
  byteSize: number;
  savedAt: number;
  cover?: Blob;
}
const urls = new Map<string, string>();
let database: Promise<IDBDatabase> | null = null;
function open() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("feel_offline_v1", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("playlists", { keyPath: "key" });
        request.result.createObjectStore("audio", { keyPath: "trackId" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        database = null;
        reject(request.error);
      };
    });
  return database;
}
async function operation<T>(
  store: string,
  mode: IDBTransactionMode,
  make: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = make(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () =>
      reject(
        transaction.error ||
          request.error ||
          new Error("Could not save the download on this device."),
      );
  });
}
export const offlineDb = {
  key(owner: string, id: string) {
    return `${owner}:${id}`;
  },
  async getPlaylist(
    owner: string,
    id: string,
  ): Promise<OfflinePlaylist | null> {
    return (
      (await operation("playlists", "readonly", (s) =>
        s.get(this.key(owner, id)),
      )) || null
    );
  },
  async listPlaylists(owner: string): Promise<OfflinePlaylist[]> {
    const all = await operation<OfflinePlaylist[]>(
      "playlists",
      "readonly",
      (s) => s.getAll(),
    );
    return all.filter((p) => p.ownerId === owner);
  },
  async putPlaylist(playlist: OfflinePlaylist) {
    await operation("playlists", "readwrite", (s) => s.put(playlist));
  },
  async getAudio(id: string): Promise<OfflineAudio | null> {
    return (await operation("audio", "readonly", (s) => s.get(id))) || null;
  },
  async putAudio(record: OfflineAudio) {
    await operation("audio", "readwrite", (s) => s.put(record));
  },
  async coverUrl(id: string): Promise<string | null> {
    if (urls.has(id)) return urls.get(id)!;
    const record = await this.getAudio(id);
    if (!record?.cover) return null;
    const url = URL.createObjectURL(record.cover);
    urls.set(id, url);
    return url;
  },
  async removePlaylist(owner: string, id: string) {
    await operation("playlists", "readwrite", (s) =>
      s.delete(this.key(owner, id)),
    );
    const all = await operation<OfflinePlaylist[]>(
      "playlists",
      "readonly",
      (s) => s.getAll(),
    );
    const referenced = new Set(all.flatMap((p) => p.tracks.map((t) => t.id)));
    const tracks = await operation<IDBValidKey[]>("audio", "readonly", (s) =>
      s.getAllKeys(),
    );
    for (const key of tracks)
      if (!referenced.has(String(key))) {
        await operation("audio", "readwrite", (s) => s.delete(key));
        const url = urls.get(String(key));
        if (url) URL.revokeObjectURL(url);
        urls.delete(String(key));
      }
  },
};

export async function offlinePlaylistDetail(owner: string, id: string) {
  const playlist = await offlineDb.getPlaylist(owner, id);
  if (!playlist) return null;
  const tracks = await Promise.all(
    playlist.tracks.map(async (track) => ({
      ...track,
      coverUrl: (await offlineDb.coverUrl(track.id)) || track.coverUrl,
    })),
  );
  const coverUrls = tracks
    .map((t) => t.coverUrl)
    .filter((x): x is string => Boolean(x))
    .slice(0, 4);
  return {
    ...playlist,
    tracks,
    trackCount: tracks.length,
    revision: 0,
    coverUrls,
    coverUrl: coverUrls[0] || playlist.coverUrl,
  };
}

export async function downloadedTracks(owner: string) {
  const playlists = await offlineDb.listPlaylists(owner);
  const tracks = new Map<string, Track>();
  for (const p of playlists)
    for (const track of p.tracks)
      if (p.completedIds.includes(track.id)) tracks.set(track.id, track);
  const result: Track[] = [];
  for (const track of tracks.values())
    if (await offlineDb.getAudio(track.id))
      result.push({
        ...track,
        coverUrl: (await offlineDb.coverUrl(track.id)) || track.coverUrl,
      });
  return result;
}
