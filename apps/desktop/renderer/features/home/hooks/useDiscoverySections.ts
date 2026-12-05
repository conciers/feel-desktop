import { api, toClientTrack, mediaUrl } from "@/shared/api";
import { useCachedResource, freshFor } from "@/shared/cache/useCachedResource";
import { useSessionOwner } from "./sessionAwareLoad";
import type { PopularItem } from "./usePopularTracks";
import type { DailyMix } from "./useDailyMixes";
const empty = { releases: [] as PopularItem[], niche: [] as PopularItem[] };
export function useDiscoverySections(mixes: DailyMix[]) {
  const owner = useSessionOwner();
  const relatedIds =
    mixes[0]?.tracks
      .flatMap((t) => t.artistList?.map((a) => a.id) || [])
      .filter((id): id is string => Boolean(id))
      .slice(0, 2) || [];
  const { data } = useCachedResource(
    `home:discovery-sections:${owner}:${relatedIds.join(",")}`,
    async () => {
      if (!owner) return empty;
      const history = await api.getHistory(undefined, 100);
      const played = new Set(history.items.map((e) => e.track.id));
      const scores = new Map<string, number>();
      for (const e of history.items)
        for (const a of e.track.artists)
          if (a.id && a.id !== "unknown")
            scores.set(
              a.id,
              (scores.get(a.id) || 0) + Math.max(1, e.playedDurationMs),
            );
      const favoriteIds = [...scores]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([id]) => id);
      const ids = [...new Set([...favoriteIds, ...relatedIds])].slice(0, 5);
      const results = await Promise.allSettled(
        ids.map((id) => api.getArtist(id)),
      );
      const artists = results.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
      const releases: PopularItem[] = [];
      const seen = new Set<string>();
      const albums = artists.flatMap((artist) =>
        [...artist.albums, ...artist.singles].map((album) => ({
          album,
          artist,
        })),
      );
      albums.sort((a, b) => (b.album.year || 0) - (a.album.year || 0));
      for (const { album, artist } of albums) {
        if (seen.has(album.id)) continue;
        seen.add(album.id);
        releases.push({
          type: "album",
          item: {
            id: album.id,
            title: album.title,
            artist: artist.name,
            coverUrl: album.cover?.url ? mediaUrl(album.cover.url) : "",
            totalTracks: album.totalTracks || album.trackCount || 0,
            albumType: "album",
          },
          playCount: 0,
        });
        if (releases.length >= 20) break;
      }
      const niche: PopularItem[] = [];
      seen.clear();
      for (let rank = 5; rank < 30; rank++)
        for (const artist of artists) {
          const track = artist.tracks[rank];
          if (
            !track ||
            played.has(track.id) ||
            seen.has(track.id) ||
            niche.length >= 20
          )
            continue;
          seen.add(track.id);
          niche.push({
            type: "track",
            item: toClientTrack(track),
            playCount: 0,
          });
        }
      return { releases, niche };
    },
    {
      isFresh: freshFor(30 * 60_000),
      sessionOnly: true,
      revalidateOnFocus: true,
    },
  );
  return data || empty;
}
