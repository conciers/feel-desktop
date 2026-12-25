/** a part of a song that is not played, in ms */
export type Cut = readonly [from: number, to: number];

interface Entry {
  /** when it was changed last, the newest one wins between two devices */
  at: number;
  /** empty once everything was put back, so the other devices hear of it */
  cuts: Cut[];
}

const STORAGE_KEY = "feel_song_cuts";
export const SHORTEST_CUT_MS = 200;
/** this much of a song has to stay */
export const LEAST_LEFT_MS = 3_000;
/** a cut this close to either end goes all the way */
const EDGE_MS = 300;
const MOST_PARTS = 40;
const MOST_SONGS = 1_500;
const NONE: Cut[] = [];

function readAll(): Map<string, Entry> {
  try {
    return new Map(
      Object.entries(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")),
    );
  } catch {
    return new Map();
  }
}

let songs = readAll();
let trial: { id: string; cut: Cut } | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    songs = readAll();
    tell();
  });

function save(): void {
  const newest = [...songs].sort(([, a], [, b]) => b.at - a.at);
  songs = new Map(newest.slice(0, MOST_SONGS));
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(songs)),
    );
  } catch {
    // full: the cuts are kept until the app is closed
  }
  tell();
}

export function subscribeCuts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** in order, never on top of each other, the same list until it changes */
export const cutsOf = (id: string | null | undefined): Cut[] =>
  (id ? songs.get(id)?.cuts : undefined) ?? NONE;

/** puts parts in order and joins the ones that touch */
export function tidyCuts(cuts: readonly Cut[], durationMs: number): Cut[] {
  const end = durationMs > 0 ? Math.round(durationMs) : Infinity;
  const result: [number, number][] = [];
  for (const [a, b] of [...cuts].sort(([a], [b]) => a - b)) {
    const from = a < EDGE_MS ? 0 : Math.round(a);
    const to = b > end - EDGE_MS ? end : Math.round(b);
    const last = result.at(-1);
    if (last && from - last[1] < SHORTEST_CUT_MS)
      last[1] = Math.max(last[1], to);
    else if (to - from >= SHORTEST_CUT_MS) result.push([from, to]);
  }
  return result.slice(0, MOST_PARTS);
}

export function playedMs(cuts: readonly Cut[], durationMs: number): number {
  const gone = cuts.reduce(
    (sum, [from, to]) =>
      sum + Math.max(0, Math.min(to, durationMs) - Math.min(from, durationMs)),
    0,
  );
  return durationMs - gone;
}

export function setCuts(
  id: string,
  cuts: readonly Cut[],
  durationMs: number,
): void {
  songs.set(id, { at: Date.now(), cuts: tidyCuts(cuts, durationMs) });
  save();
}

/** a part that is only left out to hear how it would be */
export function tryCut(id: string, cut: Cut | null): void {
  if (!cut && !trial) return;
  trial = cut && { id, cut };
  tell();
}
export const isTrying = (id: string): boolean => trial?.id === id;

/** everything the player leaves out right now */
export function skippedParts(id: string | null | undefined): Cut[] {
  const cuts = cutsOf(id);
  return trial && trial.id === id
    ? tidyCuts([...cuts, trial.cut], Infinity)
    : cuts;
}

/** where a song is over when its end was cut off, in seconds */
export function songEnd(id: string | null | undefined, seconds: number) {
  const last = cutsOf(id).at(-1);
  return last && last[1] >= seconds * 1000 - EDGE_MS
    ? Math.min(seconds, last[0] / 1000)
    : seconds;
}

/** what other devices are told, the newest song first */
export function shareCuts(isShared: (id: string) => boolean): string[] {
  return [...songs]
    .filter(([id]) => isShared(id))
    .sort(([, a], [, b]) => b.at - a.at)
    .map(
      ([id, { at, cuts }]) =>
        `${id}|${at.toString(36)}|${cuts
          .map((cut) => cut.map((ms) => ms.toString(36)).join("."))
          .join(",")}`,
    );
}

function parse(line: string): [string, Entry] | null {
  const [parts = "", at = "", ...id] = String(line).split("|").reverse();
  const entry = {
    at: parseInt(at, 36),
    cuts: parts
      .split(",")
      .filter(Boolean)
      .map((cut) => cut.split(".").map((ms) => parseInt(ms, 36)))
      .filter((cut) => cut.length === 2 && cut.every(Number.isFinite))
      .map(([from, to]) => [from!, to!] as const),
  };
  return id.length && Number.isFinite(entry.at)
    ? [id.reverse().join("|"), entry]
    : null;
}

/** shorter lists were sent whole, longer ones may lack their oldest songs */
const WHOLE_CHARS = 5_000;

/**
 * Takes over what another device knows, song by song. True when this one knows
 * something newer that the other should hear about.
 */
export function mergeCuts(
  lines: string[],
  isShared: (id: string) => boolean,
): boolean {
  const theirs = new Map(
    lines.map(parse).filter((entry): entry is [string, Entry] => !!entry),
  );
  let changed = false;
  for (const [id, entry] of theirs) {
    const own = songs.get(id);
    if (own && own.at >= entry.at) continue;
    songs.set(id, { at: entry.at, cuts: tidyCuts(entry.cuts, Infinity) });
    changed = true;
  }
  if (changed) save();

  const whole = lines.join().length < WHOLE_CHARS;
  const oldest = whole
    ? -Infinity
    : Math.min(...[...theirs.values()].map(({ at }) => at));
  return [...songs].some(
    ([id, { at }]) =>
      isShared(id) && at > oldest && at > (theirs.get(id)?.at ?? -Infinity),
  );
}
