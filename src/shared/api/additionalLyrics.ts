import { detectParser } from "@braccato/parsers";
import type { LyricsFormat, LyricsSearchResult } from "../contracts/lyrics";
export type LyricsHint = {
  title: string;
  artist: string;
  durationMs?: number;
  trackId?: string;
};
export function cleanLyricsHint(hint: LyricsHint): LyricsHint {
  return {
    ...hint,
    title: hint.title
      .replace(
        /\s*[\[(](?:official|lyrics?|audio|video|visuali[sz]er|slowed|sped up|reverb|HD|4K)\b[^\])]*[\])]/gi,
        "",
      )
      .replace(
        /\s+[–—-]\s+(?:official (?:audio|video)|lyrics? (?:video)?|audio only)\s*$/gi,
        "",
      )
      .trim(),
    artist: hint.artist.replace(/\s*-\s*Topic$/i, "").trim(),
  };
}
export const lyricKey = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
function artistMatches(expected: string, actual: string) {
  const split = (s: string) =>
    s
      .split(/,|\s+&\s+|\s+feat\.?\s+|\s+ft\.?\s+|\s+and\s+/i)
      .map(lyricKey)
      .filter(Boolean);
  return split(expected).some((a) => split(actual).includes(a));
}
async function json(url: string, signal?: AbortSignal): Promise<any> {
  const response = await fetch(url, {
    credentials: "omit",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  return response.ok ? response.json() : null;
}
function result(
  provider: string,
  content: unknown,
  format: LyricsFormat,
  hint: LyricsHint,
  matched: { title?: string; artist?: string; duration?: number } = {},
): LyricsSearchResult | null {
  if (
    typeof content !== "string" ||
    !content.trim() ||
    content.length > 1000000
  )
    return null;
  if (format === "ttml" && !/<(?:[\w-]+:)?tt(?:\s|>)/i.test(content))
    return null;
  if (
    matched.title &&
    lyricKey(cleanLyricsHint({ title: matched.title, artist: "" }).title) !==
      lyricKey(hint.title)
  )
    return null;
  if (matched.artist && !artistMatches(hint.artist, matched.artist))
    return null;
  let lines;
  try {
    lines = detectParser(content).parse(content, hint.durationMs);
  } catch {
    return null;
  }
  if (!lines?.some((l) => l.words.trim())) return null;
  const fits =
    !hint.durationMs ||
    !matched.duration ||
    Math.abs(matched.duration * 1000 - hint.durationMs) <
      Math.max(5000, hint.durationMs * 0.03);
  const timed =
    fits && format !== "plain" && lines.some((l) => l.startTimeMs > 0);
  const words =
    timed && lines.some((l) => l.parts?.some((p) => p.durationMs > 0));
  // Keep the text when another release has different timing; do not invent sync.
  const text = timed ? content : lines.map((l) => l.words).join("\n");
  const syncLevel = words ? "word_level" : timed ? "line_level" : "plain";
  return {
    provider,
    cached: false,
    candidate: {
      provider,
      matchedTrack: {
        title: matched.title || hint.title,
        artists: [matched.artist || hint.artist],
        ...(matched.duration ? { durationMs: matched.duration * 1000 } : {}),
      },
      lyrics: { content: text, format: timed ? format : "plain" },
      syncLevel,
      contentKind: words ? "word_synced" : timed ? "line_synced" : "plain",
      quality: {
        total: words ? 96 : timed ? 84 : 54,
        match: 95,
        content: 85,
        sync: words ? 95 : timed ? 80 : 0,
        source: 85,
        reasons: [
          fits
            ? "Matched metadata; validated source timing"
            : "Text retained; source timing differs from this recording",
        ],
      },
    },
  };
}
export async function findBetterLyrics(hint: LyricsHint, signal?: AbortSignal) {
  const params = new URLSearchParams({ s: hint.title, a: hint.artist });
  if (hint.durationMs)
    params.set("d", String(Math.round(hint.durationMs / 1000)));
  let data = await json(
    `https://api.betterlyrics.org/getLyrics?${params}`,
    signal,
  );
  if (!data?.ttml && params.has("d") && !signal?.aborted) {
    // The public catalogue stores duration-specific and metadata-only entries.
    params.delete("d");
    data = await json(
      `https://api.betterlyrics.org/getLyrics?${params}`,
      signal,
    );
  }
  return result("Better Lyrics", data?.ttml, "ttml", hint);
}
export async function findBiniLyrics(hint: LyricsHint, signal?: AbortSignal) {
  let data = await json(
    `https://lyrics-api.binimum.org/getLyrics?q=${encodeURIComponent(`${hint.title} ${hint.artist}`)}`,
    signal,
  );
  const matches = (r: any) =>
    lyricKey(
      cleanLyricsHint({ title: r.track_name || "", artist: "" }).title,
    ) === lyricKey(hint.title) &&
    artistMatches(hint.artist, r.artist_name || "");
  let rows = Array.isArray(data?.results) ? data.results.filter(matches) : [];
  if (!rows.length && !signal?.aborted) {
    data = await json(
      `https://lyrics-api.binimum.org/getLyrics?q=${encodeURIComponent(hint.title)}`,
      signal,
    );
    rows = Array.isArray(data?.results) ? data.results.filter(matches) : [];
  }
  rows.sort(
    (a: any, b: any) =>
      Math.abs(Number(a.duration) * 1000 - (hint.durationMs || 0)) -
      Math.abs(Number(b.duration) * 1000 - (hint.durationMs || 0)),
  );
  for (const row of rows.slice(0, 2)) {
    if (signal?.aborted) return null;
    let url;
    try {
      url = new URL(row.lyricsUrl, "https://lyrics-storage.binimum.org/");
    } catch {
      continue;
    }
    if (
      url.protocol !== "https:" ||
      !["lyrics-storage.binimum.org", "lrc.red"].includes(url.hostname)
    )
      continue;
    const response = await fetch(url, {
      credentials: "omit",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
        : AbortSignal.timeout(10000),
    });
    if (!response.ok) continue;
    const found = result("BiniLyrics", await response.text(), "ttml", hint, {
      title: row.track_name,
      artist: row.artist_name,
      duration: Number(row.duration),
    });
    if (found) return found;
  }
  return null;
}
export async function findUnisonLyrics(hint: LyricsHint, signal?: AbortSignal) {
  const params = new URLSearchParams({ song: hint.title, artist: hint.artist });
  if (hint.durationMs)
    params.set("duration", String(Math.round(hint.durationMs / 1000)));
  if (hint.trackId && /^[\w-]{11}$/.test(hint.trackId))
    params.set("v", hint.trackId);
  let data = await json(`https://unison.boidu.dev/lyrics?${params}`, signal);
  if (!data?.success && params.has("v") && !signal?.aborted) {
    params.delete("v");
    data = await json(`https://unison.boidu.dev/lyrics?${params}`, signal);
  }
  const row = data?.success && data.data;
  if (!row || !["ttml", "lrc", "plain"].includes(row.format)) return null;
  return result("Unison", row.lyrics, row.format, hint, {
    title: row.song,
    artist: row.artist,
    duration: Number(row.duration),
  });
}
