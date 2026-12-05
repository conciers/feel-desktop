import {
  detectParser,
  detectFormat,
  parseLRC,
  parseTTMLContent,
  type Lyric,
  type LyricPart,
} from "@braccato/parsers";
import { readLyricsfile } from "@/shared/lib/lyricsfile";

export interface WordData {
  timeMs: number;
  endMs: number;
  text: string;
  isBackground?: boolean;
}

export interface SyncedLine {
  timeMs: number;
  durationMs?: number;
  text: string;
  isInstrumental?: boolean;
  words?: WordData[];
}

export interface ParsedLyrics {
  braccatoLyrics: Lyric[];
  syncedLines: SyncedLine[];
  plainLyrics: string | null;
}

function tryParseRichsync(raw: string): Lyric[] | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const lines = JSON.parse(trimmed);
    if (
      !Array.isArray(lines) ||
      lines.length === 0 ||
      typeof lines[0]?.ts !== "number"
    ) {
      return null;
    }
    return lines.map((line: any): Lyric => {
      const startMs = Math.round(line.ts * 1000);
      const endMs = Math.round(line.te * 1000);
      const durationMs = Math.max(0, endMs - startMs);
      const wordsArray: { c: string; o?: number }[] = Array.isArray(line.l)
        ? line.l
        : [];

      // Musixmatch richsync emits spaces as standalone tokens { c: " ", o: ... }.
      // Merge whitespace tokens into preceding word so words carry their natural trailing space.
      const mergedWords: { c: string; o?: number }[] = [];
      for (const w of wordsArray) {
        if (!w || typeof w.c !== "string") continue;
        if (w.c.trim().length === 0) {
          if (mergedWords.length > 0) {
            mergedWords[mergedWords.length - 1] = {
              ...mergedWords[mergedWords.length - 1],
              c: mergedWords[mergedWords.length - 1].c + w.c,
            };
          }
        } else {
          mergedWords.push(w);
        }
      }

      const text = mergedWords.map((w) => w.c).join("");
      const offsets = mergedWords.map((w) => Math.round((w.o ?? 0) * 1000));
      // Legacy exports sometimes contain absolute timestamps. Decide once for the
      // whole line, only when relative offsets cannot fit within its duration.
      const absolute =
        offsets.some((offset) => offset > durationMs) &&
        offsets.every((offset) => offset >= startMs && offset <= endMs);
      const origin = absolute ? 0 : startMs;

      const parts: LyricPart[] = mergedWords.map((w, i, arr): LyricPart => {
        const rawOffsetMs = Math.round((w.o ?? 0) * 1000);
        const wordStart = origin + rawOffsetMs;
        const nextRaw = arr[i + 1]?.o;
        const nextWordStart =
          nextRaw !== undefined ? origin + Math.round(nextRaw * 1000) : endMs;
        return {
          startTimeMs: wordStart,
          durationMs: Math.max(0, nextWordStart - wordStart),
          words: w.c,
        };
      });

      return {
        startTimeMs: startMs,
        durationMs,
        words: text,
        parts: parts.length > 0 ? parts : undefined,
      };
    });
  } catch {
    return null;
  }
}

function tryParseMxmSubtitles(raw: string): Lyric[] | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const lines = JSON.parse(trimmed);
    if (
      !Array.isArray(lines) ||
      lines.length === 0 ||
      typeof lines[0]?.time?.total !== "number"
    ) {
      return null;
    }
    return lines
      .map((line: any): Lyric | null => {
        const text = typeof line.text === "string" ? line.text.trim() : "";
        if (!text) return null;
        const startMs = Math.round(Number(line.time?.total ?? 0) * 1000);
        return {
          startTimeMs: startMs,
          durationMs: 0,
          words: text,
        };
      })
      .filter((l): l is Lyric => Boolean(l));
  } catch {
    return null;
  }
}

// Only explicit source end times establish silence; never infer a beat from text.
export function withInstrumentalGaps(
  lines: Lyric[],
  durationMs?: number,
): Lyric[] {
  if (!lines.some((l) => l.startTimeMs > 0)) return lines;
  const out: Lyric[] = [];
  let previousEnd = 0;
  let endKnown = true;
  for (const line of lines) {
    if (
      endKnown &&
      line.startTimeMs - previousEnd >= 2000 &&
      !line.isInstrumental
    ) {
      out.push({
        startTimeMs: previousEnd,
        durationMs: line.startTimeMs - previousEnd,
        words: "",
        isInstrumental: true,
      });
    }
    out.push(line);
    endKnown = (line.durationMs || 0) > 0;
    previousEnd = Math.max(
      previousEnd,
      line.startTimeMs + Math.max(0, line.durationMs || 0),
    );
  }
  if (
    endKnown &&
    durationMs &&
    durationMs - previousEnd >= 2000 &&
    !lines.at(-1)?.isInstrumental
  ) {
    out.push({
      startTimeMs: previousEnd,
      durationMs: durationMs - previousEnd,
      words: "",
      isInstrumental: true,
    });
  }
  return out;
}

export function parseRawLyrics(
  raw: string,
  _format?: string,
  songDurationMs?: number,
): ParsedLyrics {
  if (!raw || !raw.trim()) {
    return { braccatoLyrics: [], syncedLines: [], plainLyrics: null };
  }

  const trimmed = raw.trim();

  try {
    const lyricsfile =
      _format === "lyricsfile" ? readLyricsfile(trimmed) : null;
    const fileLyrics: Lyric[] | null = lyricsfile
      ? lyricsfile.lines.map((line, index, lines) => {
          const end =
            line.end_ms ??
            lines[index + 1]?.start_ms ??
            songDurationMs ??
            line.start_ms + 4000;
          return {
            startTimeMs: line.start_ms,
            durationMs: Math.max(1, end - line.start_ms),
            words: line.text,
            parts: line.words?.map((word, wi, words) => ({
              words: word.text,
              startTimeMs: word.start_ms,
              durationMs: Math.max(
                1,
                (word.end_ms ?? words[wi + 1]?.start_ms ?? end) - word.start_ms,
              ),
            })),
          };
        })
      : null;
    const richsyncLyrics = tryParseRichsync(trimmed);
    const mxmSubtitles = richsyncLyrics ? null : tryParseMxmSubtitles(trimmed);
    const format = detectFormat(trimmed);
    const sourceLyrics: Lyric[] =
      fileLyrics ??
      richsyncLyrics ??
      mxmSubtitles ??
      (_format !== "plain" && format === "ttml"
        ? parseTTMLContent(trimmed, { songDurationMs, instrumentalGapMs: 2000 })
            .lyrics
        : _format !== "plain" && format === "lrc"
          ? parseLRC(trimmed, songDurationMs ?? 0, { instrumentalGapMs: 2000 })
          : detectParser(trimmed).parse(trimmed, songDurationMs));
    const braccatoLyrics =
      _format === "plain"
        ? sourceLyrics
        : withInstrumentalGaps(sourceLyrics, songDurationMs);

    if (!braccatoLyrics || braccatoLyrics.length === 0) {
      return {
        braccatoLyrics: [],
        syncedLines: [],
        plainLyrics: trimmed || null,
      };
    }

    // Keep source word/syllable timings; estimate only where the source has lines.
    for (let i = 0; i < braccatoLyrics.length; i++) {
      const line = braccatoLyrics[i];
      if (
        _format === "plain" ||
        !braccatoLyrics.some((l) => l.startTimeMs > 0) ||
        line.parts?.length ||
        !line.words.trim()
      )
        continue;
      const end =
        line.durationMs > 0
          ? line.startTimeMs + line.durationMs
          : (braccatoLyrics[i + 1]?.startTimeMs ??
            songDurationMs ??
            line.startTimeMs + 4000);
      const duration = Math.max(1, Math.min(12000, end - line.startTimeMs));
      const tokens = line.words.match(/\S+\s*/gu) || [];
      const weights = tokens.map((word) =>
        Math.max(1, Array.from(word.trim()).length),
      );
      const total = weights.reduce((a, b) => a + b, 0);
      let offset = 0;
      line.durationMs = duration;
      line.parts = tokens.map((words, j) => {
        const startTimeMs = line.startTimeMs + (duration * offset) / total;
        offset += weights[j];
        return {
          words,
          startTimeMs,
          durationMs: (duration * weights[j]) / total,
        };
      });
    }
    const syncedLines: SyncedLine[] = braccatoLyrics.map((line) => ({
      timeMs: line.startTimeMs,
      durationMs: line.durationMs,
      text: line.words,
      isInstrumental: Boolean((line as any).isInstrumental),
      words: line.parts?.map((p) => ({
        timeMs: p.startTimeMs,
        endMs: p.startTimeMs + p.durationMs,
        text: p.words,
        isBackground: p.isBackground,
      })),
    }));

    const plainLyrics = braccatoLyrics
      .filter((l) => !l.isInstrumental)
      .map((l) => l.words)
      .join("\n")
      .trim();

    return {
      braccatoLyrics,
      syncedLines,
      plainLyrics: plainLyrics || null,
    };
  } catch {
    return {
      braccatoLyrics: [],
      syncedLines: [],
      plainLyrics: trimmed || null,
    };
  }
}

export function applyLyricsOffset(
  parsed: {
    braccatoLyrics: Lyric[];
    syncedLines: SyncedLine[];
  },
  offsetMs: number,
): {
  braccatoLyrics: Lyric[];
  syncedLines: SyncedLine[];
} {
  if (!offsetMs) {
    return parsed;
  }

  const braccatoLyrics: Lyric[] = parsed.braccatoLyrics.map((line) => {
    const startTimeMs = Math.max(0, line.startTimeMs + offsetMs);
    const parts = line.parts?.map((part) => ({
      ...part,
      startTimeMs: Math.max(0, part.startTimeMs + offsetMs),
    }));
    const timedRomanization = line.timedRomanization?.map((part) => ({
      ...part,
      startTimeMs: Math.max(0, part.startTimeMs + offsetMs),
    }));
    return {
      ...line,
      startTimeMs,
      ...(parts ? { parts } : {}),
      ...(timedRomanization ? { timedRomanization } : {}),
    };
  });

  const syncedLines = parsed.syncedLines.map((line) => {
    const timeMs = Math.max(0, line.timeMs + offsetMs);
    const words = line.words?.map((word) => ({
      ...word,
      timeMs: Math.max(0, word.timeMs + offsetMs),
      endMs: Math.max(0, word.endMs + offsetMs),
    }));
    return {
      ...line,
      timeMs,
      ...(words ? { words } : {}),
    };
  });

  return { braccatoLyrics, syncedLines };
}
