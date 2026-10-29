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
  const selected: MixSeed[] = [];
  const artists = new Set<string>();
  for (const seed of ranked) {
    if (selected.length >= limit) break;
    if (seed.artists.some((name) => artists.has(name.toLowerCase()))) continue;
    selected.push(seed);
    seed.artists.forEach((name) => artists.add(name.toLowerCase()));
  }
  for (const seed of ranked) {
    if (selected.length >= limit) break;
    if (!selected.some((s) => s.id === seed.id)) selected.push(seed);
  }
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
  // Related songs by other artists lead, but familiar artists can still appear.
  const discovery = pool.filter(
    (t) => !t.artists.some((a) => seedArtists.has(a.name.toLowerCase())),
  );
  const familiar = pool.filter((t) =>
    t.artists.some((a) => seedArtists.has(a.name.toLowerCase())),
  );
  const result: Track[] = [];
  const artistCounts = new Map<string, number>();
  for (const track of [...discovery, ...familiar]) {
    if (result.length >= limit) break;
    const artists = track.artists.map((a) => a.name.toLowerCase());
    if (artists.some((a) => (artistCounts.get(a) ?? 0) >= 3)) continue;
    result.push(track);
    artists.forEach((a) => artistCounts.set(a, (artistCounts.get(a) ?? 0) + 1));
  }
  return result;
}
