import type { Track } from "@/shared/types";

/** a song the way devices tell each other about it */
export function remoteTrackSnapshot(track: Track) {
  return {
    id: track.id,
    title: track.title?.trim().slice(0, 500) || "Unknown track",
    artists: track.artistList?.length
      ? track.artistList
          .filter((a) => a.name?.trim())
          .slice(0, 30)
          .map((a) => ({
            id: (a.id || a.name).slice(0, 300),
            name: a.name.slice(0, 300),
          }))
      : [{ name: track.artists || "Unknown artist" }],
    durationMs: track.durationMs || 0,
    ...(track.coverUrl?.startsWith("https:")
      ? { cover: { url: track.coverUrl.slice(0, 2000) } }
      : {}),
  };
}
