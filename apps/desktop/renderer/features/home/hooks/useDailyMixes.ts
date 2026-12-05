import { useEffect } from "react";
import { api, toClientTrack, getAuthSession } from "@/shared/api";
import { queryCache } from "@/shared/cache/queryCache";
import type { Track } from "@/shared/types";
import type { CollectionPageData } from "@/features/collection/hooks/useCollection";
import { loadWithRetry, useSessionOwner } from "./sessionAwareLoad";
import {
  assemblePersonalMix,
  selectMixSeeds,
  type MixSeed,
} from "../lib/personalMix";
import { freshFor, useCachedResource } from "@/shared/cache/useCachedResource";

export interface DailyMix {
  id: string;
  title: string;
  description: string;
  clusterArtists: string[];
  coverUrl?: string;
  trackCount: number;
  tracks: Track[];
}

export function getDailyMixArtists(
  clusterArtists?: string[],
  tracks?: Track[],
  targetCount: number = 4,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const addName = (raw?: string) => {
    if (!raw) return;
    const name = raw.trim();
    if (
      !name ||
      name.toLowerCase() === "unknown" ||
      seen.has(name.toLowerCase())
    ) {
      return;
    }
    seen.add(name.toLowerCase());
    result.push(name);
  };

  if (Array.isArray(clusterArtists)) {
    for (const name of clusterArtists) {
      addName(name);
      if (result.length >= targetCount) return result;
    }
  }

  if (Array.isArray(tracks)) {
    for (const track of tracks) {
      if (track.artistList && track.artistList.length > 0) {
        for (const a of track.artistList) {
          addName(a.name);
          if (result.length >= targetCount) return result;
        }
      } else if (track.artists) {
        const parts = track.artists
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        for (const part of parts) {
          addName(part);
          if (result.length >= targetCount) return result;
        }
      }
    }
  }

  return result;
}

const EMPTY_MIXES: DailyMix[] = [];

async function loadPersonalMix(owner: string): Promise<DailyMix[]> {
  if (!owner || getAuthSession()?.user?.id !== owner) return [];
  const seeds = new Map<string, MixSeed>();
  // The history is account-backed; local counters retain longer-term favorites.
  let cursor: string | undefined;
  const sessions = new Set<string>();
  for (let page = 0; page < 5; page++) {
    const history = await api.getHistory(cursor, 100);
    if (getAuthSession()?.user?.id !== owner) return [];
    for (const event of history.items) {
      if (!event.track?.id || sessions.has(event.playbackSessionId)) continue;
      sessions.add(event.playbackSessionId);
      // Full listens dominate, but a new listener can still get a mix from brief plays.
      const listenWeight =
        event.completed || event.playedDurationMs >= 30_000
          ? 1 + (event.loopCount || 0)
          : Math.max(0.05, event.playedDurationMs / 30_000);
      const old = seeds.get(event.track.id);
      seeds.set(event.track.id, {
        id: event.track.id,
        artists: event.track.artists.map((a) => a.name),
        listens: (old?.listens ?? 0) + listenWeight,
        seconds: (old?.seconds ?? 0) + event.playedDurationMs / 1000,
      });
    }
    if (!history.nextCursor || history.nextCursor === cursor) break;
    cursor = history.nextCursor;
  }
  const { useListeningStats } =
    await import("@/features/settings/store/listeningStatsStore");
  if (getAuthSession()?.user?.id !== owner) return [];
  const local = useListeningStats.getState().accounts[owner] ?? {};
  for (const [id, entry] of Object.entries(local)) {
    const old = seeds.get(id);
    seeds.set(id, {
      id,
      artists: old?.artists ?? entry.artist.split(",").map((a) => a.trim()),
      listens: Math.max(
        old?.listens ?? 0,
        entry.listens || Math.min(entry.seconds / 30, 1),
      ),
      seconds: Math.max(old?.seconds ?? 0, entry.seconds),
    });
  }
  const selected = selectMixSeeds([...seeds.values()]);
  if (!selected.length) return [];
  const radios = await Promise.allSettled(
    selected.map((seed) => api.getRadio(seed.id, { k: 25 })),
  );
  if (getAuthSession()?.user?.id !== owner) return [];
  const tracks = assemblePersonalMix(
    selected,
    radios.map((radio) =>
      radio.status === "fulfilled" ? radio.value.items : [],
    ),
  ).map(toClientTrack);
  if (!tracks.length)
    throw new Error("Related tracks are temporarily unavailable");
  return [
    {
      id: `personal-discovery-${owner}`,
      title: "Made for you",
      description:
        "Similar sounds, new discoveries � inspired by your most-played songs.",
      clusterArtists: getDailyMixArtists([], tracks, 4),
      coverUrl: tracks[0]?.coverUrl,
      trackCount: tracks.length,
      tracks,
    },
  ];
}

function primeMixCollections(mixes: DailyMix[]): void {
  for (const mix of mixes) {
    const collectionData: CollectionPageData = {
      type: "playlist",
      title: mix.title,
      author:
        mix.clusterArtists.length > 0
          ? mix.clusterArtists.join(", ")
          : "Daily Mix",
      description: mix.description,
      coverUrl: mix.coverUrl || "",
      tracks: mix.tracks,
    };
    queryCache.set(`collection:playlist:${mix.id}`, collectionData);
  }
}

export function dailyMixesCacheKey(owner: string): string {
  return `home:personal-discovery-v2:${owner}`;
}

const DAILY_MIXES_POLICY = {
  isFresh: freshFor(10 * 60_000),
  revalidateOnFocus: true,
  sessionOnly: true,
};

export function useDailyMixes() {
  const owner = useSessionOwner();
  const { data, isLoading } = useCachedResource(
    dailyMixesCacheKey(owner),
    () =>
      loadWithRetry(
        () => loadPersonalMix(owner),
        () => true,
      ),
    DAILY_MIXES_POLICY,
  );

  useEffect(() => {
    if (data) primeMixCollections(data);
  }, [data]);

  return { data: data ?? EMPTY_MIXES, isLoading };
}
