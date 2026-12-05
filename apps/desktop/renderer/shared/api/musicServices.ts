import { getValidAccessToken } from "./auth-session";
import { getApiBaseUrl } from "./baseUrl";
import {
  cleanLyricsHint,
  lyricKey,
  findBetterLyrics,
  findBiniLyrics,
  findUnisonLyrics,
} from "./additionalLyrics";
import { innertubeCatalog } from "@/shared/youtube";
import { readLyricsfile } from "../lib/lyricsfile";
import type {
  LyricsCandidate,
  LyricsSearchResult,
  LyricsStreamEvent,
} from "../contracts/lyrics";
export const PUBLIC_MUSIC_API = "https://api.tryliner.fun";
// Public music reads only. Never forward Feel account tokens to another service.
export async function publicMusicRequest<T>(
  path: string,
  fallback: () => Promise<T>,
): Promise<T> {
  try {
    const response = await fetch(PUBLIC_MUSIC_API + path, {
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return (await response.json()) as T;
  } catch {}
  return fallback();
}
type Hint = {
  title: string;
  artist: string;
  durationMs?: number;
  trackId?: string;
};
async function findLrclibLyrics(
  hint: Hint,
  signal?: AbortSignal,
): Promise<LyricsSearchResult | null> {
  if (!hint.title.trim() || !hint.artist.trim()) return null;
  hint = cleanLyricsHint(hint);
  const title = hint.title;
  const artist = hint.artist.split(/,| feat\.? | & /i)[0].trim();
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const params = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    const response = await fetch(`https://lrclib.net/api/search?${params}`, {
      signal: controller.signal,
      headers: { "Lrclib-Client": "Feel/0.2 (https://feel-music.grassyiris20.chatgpt.site)" },
      credentials: "omit",
    });
    if (!response.ok)
      throw new Error(`Lyrics service returned ${response.status}`);
    const body = await response.json();
    const records = Array.isArray(body) ? body : [];
    const normalize = lyricKey;
    const matches = (r: any) =>
      normalize(
        cleanLyricsHint({ title: r.trackName || "", artist: "" }).title,
      ) === normalize(title) &&
      normalize(r.artistName || "").includes(normalize(artist));
    let eligible = records.filter(matches);
    if (!eligible.length && !controller.signal.aborted) {
      // Structured LRCLIB search can miss punctuation/decorated titles. A broad
      // title search is safe only with the same strict artist/title validation.
      const broad = await fetch(
        `https://lrclib.net/api/search?${new URLSearchParams({ q: title })}`,
        {
          signal: controller.signal,
          credentials: "omit",
        },
      );
      if (broad.ok) {
        const rows = await broad.json();
        if (Array.isArray(rows)) eligible = rows.filter(matches);
      }
    }
    const fitsRecording = (record: any) =>
      !hint.durationMs ||
      !record.duration ||
      Math.abs(record.duration * 1000 - hint.durationMs) <
        Math.max(5000, hint.durationMs * 0.03);
    eligible.sort(
      (a, b) =>
        Number(fitsRecording(b)) - Number(fitsRecording(a)) ||
        Number(Boolean(b.hasWordSync)) - Number(Boolean(a.hasWordSync)) ||
        Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)) ||
        Math.abs(a.duration * 1000 - (hint.durationMs || a.duration * 1000)) -
          Math.abs(b.duration * 1000 - (hint.durationMs || b.duration * 1000)),
    );
    const record = eligible[0];
    if (!record) return null;
    const durationMatches = fitsRecording(record);
    const file =
      record.hasWordSync && typeof record.lyricsfile === "string"
        ? readLyricsfile(record.lyricsfile)
        : null;
    const wordTimed =
      durationMatches &&
      Boolean(file?.lines.some((line) => line.words?.length));
    const content =
      (wordTimed ? record.lyricsfile : "") ||
      (durationMatches ? record.syncedLyrics : "") ||
      record.plainLyrics ||
      (record.syncedLyrics
        ? record.syncedLyrics.replace(/\[[^\]]+\]/g, "").trim()
        : "") ||
      (record.instrumental ? "[INSTRUMENTAL]" : "");
    if (!content) return null;
    const synced =
      durationMatches && (wordTimed || Boolean(record.syncedLyrics));
    const candidate: LyricsCandidate = {
      provider: "LRCLIB",
      matchedTrack: {
        title: record.trackName,
        artists: [record.artistName],
        durationMs: record.duration * 1000,
      },
      lyrics: {
        format: wordTimed ? "lyricsfile" : synced ? "lrc" : "plain",
        content,
      },
      contentKind: wordTimed ? "word_synced" : synced ? "line_synced" : "plain",
      syncLevel: wordTimed ? "word_level" : synced ? "line_level" : "plain",
      quality: {
        total: wordTimed ? 97 : synced ? 85 : 55,
        match: 95,
        content: 80,
        sync: synced ? 80 : 0,
        source: 80,
        reasons: [
          durationMatches
            ? "Matched artist, title and recording length"
            : "Matched artist and title; timing differs for this recording",
        ],
      },
    };
    return { provider: "LRCLIB", cached: false, candidate };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
export async function findPublicLyrics(
  hint: Hint,
  signal?: AbortSignal,
): Promise<LyricsSearchResult | null> {
  const all = await findAllPublicLyrics(hint, signal);
  return all[0] || null;
}
async function findGeniusLyrics(hint: Hint, signal?: AbortSignal): Promise<LyricsSearchResult | null> {
 const token=await getValidAccessToken(); if(!token || signal?.aborted)return null;
 const params=new URLSearchParams({title:hint.title,artist:hint.artist,durationMs:String(hint.durationMs||0),provider:"genius"});
 const response=await fetch(getApiBaseUrl()+"/v1/me/lyrics/providers?"+params,{headers:{authorization:"Bearer "+token},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});
 if(!response.ok)return null;
 const body=await response.json();return body.results?.find((r:LyricsSearchResult)=>r.provider==="Genius"&&r.candidate?.lyrics?.content)||null;
}
function publicLyricQueries(
  hint: Hint,
  signal?: AbortSignal,
): Promise<LyricsSearchResult | null>[] {
  hint = cleanLyricsHint(hint);
  return [
    findLrclibLyrics(hint, signal),
    findGeniusLyrics(hint, signal),
    findBetterLyrics(hint, signal),
    findBiniLyrics(hint, signal),
    findUnisonLyrics(hint, signal),
    (async (): Promise<LyricsSearchResult | null> => {
      if (!hint.trackId || !/^[\w-]{11}$/.test(hint.trackId)) return null;
      const content = await innertubeCatalog.getLyrics(
        hint.trackId,
        signal
          ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
          : AbortSignal.timeout(10000),
      );
      if (!content) return null;
      return {
        provider: "YouTube Music",
        cached: false,
        candidate: {
          provider: "YouTube Music",
          matchedTrack: { title: hint.title, artists: [hint.artist] },
          lyrics: { format: "plain", content },
          contentKind: "plain",
          syncLevel: "plain",
          quality: {
            total: 65,
            match: 100,
            content: 85,
            sync: 0,
            source: 85,
            reasons: ["Lyrics attached to this recording"],
          },
        },
      };
    })(),
    (async (): Promise<LyricsSearchResult | null> => {
      const found = await window.feelElectron?.getPublicNeteaseLyrics?.(hint);
      if (!found || signal?.aborted) return null;
      return {
        provider: "NetEase",
        cached: false,
        candidate: {
          provider: "NetEase",
          matchedTrack: {
            title: found.title,
            artists: [found.artist],
            durationMs: hint.durationMs || 0,
          },
          lyrics: { format: "lrc", content: found.content },
          contentKind: "line_synced",
          syncLevel: "line_level",
          quality: {
            total: 82,
            match: 95,
            content: 80,
            sync: 80,
            source: 80,
            reasons: ["Matched title, artist and duration"],
          },
        },
      };
    })(),
    (async (): Promise<LyricsSearchResult | null> => {
      const found = await window.feelElectron?.getPublicTimedLyrics?.(hint);
      if (!found || signal?.aborted) return null;
      return {
        provider: "AMLL",
        cached: false,
        candidate: {
          provider: "AMLL",
          matchedTrack: {
            title: found.title,
            artists: [found.artist],
            durationMs: hint.durationMs || 0,
          },
          lyrics: { format: "ttml", content: found.content },
          contentKind: "word_synced",
          syncLevel: "word_level",
          quality: {
            total: 96,
            match: 95,
            content: 95,
            sync: 100,
            source: 95,
            reasons: ["Matched title and artist; source word timings"],
          },
        },
      };
    })(),
    (async (): Promise<LyricsSearchResult | null> => {
      const response = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(hint.artist)}/${encodeURIComponent(hint.title)}`,
        {
          credentials: "omit",
          signal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
            : AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) return null;
      const { lyrics } = await response.json();
      if (
        typeof lyrics !== "string" ||
        !lyrics.trim() ||
        lyrics.length > 1000000
      )
        return null;
      return {
        provider: "lyrics.ovh",
        cached: false,
        candidate: {
          provider: "lyrics.ovh",
          matchedTrack: { title: hint.title, artists: [hint.artist] },
          lyrics: { format: "plain", content: lyrics },
          contentKind: "plain",
          syncLevel: "plain",
          quality: {
            total: 45,
            match: 80,
            content: 70,
            sync: 0,
            source: 65,
            reasons: ["Exact artist/title lookup; plain lyrics"],
          },
        },
      };
    })(),
  ];
}
async function findAllPublicLyrics(
  hint: Hint,
  signal?: AbortSignal,
): Promise<LyricsSearchResult[]> {
  const results = await Promise.allSettled(publicLyricQueries(hint, signal));
  if (signal?.aborted)
    throw signal.reason || new DOMException("Aborted", "AbortError");
  return results
    .flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))
    .sort((a, b) => b.candidate.quality.total - a.candidate.quality.total);
}
export async function* publicLyricsEvents(
  id: string,
  hint: Hint,
  signal?: AbortSignal,
): AsyncGenerator<LyricsStreamEvent> {
  yield {
    type: "metadata",
    track: {
      id,
      title: hint.title,
      artists: [{ id: "", name: hint.artist }],
      durationMs: hint.durationMs || 0,
    },
  };
  const pending = new Map(
    publicLyricQueries({ ...hint, trackId: id }, signal).map(
      (promise, index) =>
        [
          index,
          promise.then(
            (result) => ({ index, result }),
            () => ({ index, result: null }),
          ),
        ] as const,
    ),
  );
  const results: LyricsSearchResult[] = [];
  while (pending.size) {
    const { index, result } = await Promise.race(pending.values());
    pending.delete(index);
    if (signal?.aborted)
      throw signal.reason || new DOMException("Aborted", "AbortError");
    if (!result) continue;
    results.push(result);
    yield {
      type: "provider",
      provider: result.candidate.provider,
      status: "found",
      syncLevel: result.candidate.syncLevel,
      candidate: result.candidate,
    };
  }
  results.sort((a, b) => b.candidate.quality.total - a.candidate.quality.total);
  const found = results[0];
  if (found) {
    yield {
      type: "done",
      cached: false,
      best: {
        provider: found.candidate.provider,
        quality: found.candidate.quality.total,
        syncLevel: found.candidate.syncLevel,
      },
    };
  } else yield { type: "done", cached: false, status: "not_found" };
}
