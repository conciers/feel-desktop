import type { Track } from "@/shared/contracts/track";

export interface MixSeed {
  id: string;
  artists: string[];
  listens: number;
  seconds: number;
}

// Keep the strongest seed, then make room for other parts of the listener's taste.
export function selectMixSeeds(seeds: MixSeed[], limit = 4): MixSeed[] {
  const ranked = [...seeds]
    .filter((s) => s.listens > 0)
    .sort((a, b) => b.listens - a.listens || b.seconds - a.seconds);
  const strongest = ranked[0]?.listens ?? 0;
  // Do not force unrelated artists into the seed set just for variety.
  const selected = ranked
    .filter((seed) => seed.listens >= strongest * 0.5)
    .slice(0, Math.min(limit, 3));
  return selected;
}

export function assemblePersonalMix(
  seeds: MixSeed[],
  radios: Track[][],
  limit = 30,
): Track[] {
  const seedIds = new Set(seeds.map((s) => s.id));
  const seedArtists = new Set(
    seeds.flatMap((s) => s.artists.map((a) => a.toLowerCase())),
  );
  const seenIds = new Set<string>();
  const seenSongs = new Set<string>();
  const pool: Track[] = [];
  // Interleave providers' ranked related tracks rather than exhausting one seed.
  for (let row = 0; row < Math.max(0, ...radios.map((r) => r.length)); row++) {
    for (const radio of radios) {
      const track = radio[row];
      if (!track || seedIds.has(track.id) || seenIds.has(track.id)) continue;
      const key = `${track.title.trim().toLowerCase()}|${track.artists
        .map((a) => a.name.toLowerCase())
        .sort()
        .join(",")}`;
      if (seenSongs.has(key)) continue;
      seenIds.add(track.id);
      seenSongs.add(key);
      pool.push(track);
    }
  }
  const support = (track: Track) =>
    radios.filter((radio) =>
      radio.some((candidate) => candidate.id === track.id),
    ).length;
  const rank = (track: Track) =>
    Math.min(
      ...radios.map((radio) => {
        const index = radio.findIndex((candidate) => candidate.id === track.id);
        return index < 0 ? Infinity : index;
      }),
    );
  // Shared recommendations are stronger evidence than a random autoplay tail.
  pool.sort((a, b) => support(b) - support(a) || rank(a) - rank(b));
  const discovery = pool.filter(
    (t) =>
      !t.artists.some((a) => seedArtists.has(a.name.toLowerCase())) &&
      (support(t) >= 2 || rank(t) < 8),
  );
  const familiar = pool.filter((t) =>
    t.artists.some((a) => seedArtists.has(a.name.toLowerCase())),
  );
  const result: Track[] = [];
  const artistCounts = new Map<string, number>();
  const ordered = Array.from(
    { length: Math.max(discovery.length, familiar.length) },
    (_, i) => [familiar[i], discovery[i]],
  )
    .flat()
    .filter((track): track is Track => Boolean(track));
  for (const track of ordered) {
    if (result.length >= limit) break;
    const artists = track.artists.map((a) => a.name.toLowerCase());
    if (artists.some((a) => (artistCounts.get(a) ?? 0) >= 3)) continue;
    result.push(track);
    artists.forEach((a) => artistCounts.set(a, (artistCounts.get(a) ?? 0) + 1));
  }
  return result;
}
