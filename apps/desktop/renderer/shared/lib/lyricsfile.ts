import { parseDocument } from "yaml";

export interface LyricsfileLine {
  text: string;
  start_ms: number;
  end_ms?: number;
  words?: { text: string; start_ms: number; end_ms?: number }[];
}
export interface Lyricsfile {
  lines: LyricsfileLine[];
  plain?: string;
  instrumental: boolean;
}
const time = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 86400000;

/** Public YAML is data, never executable tags or expandable aliases. */
export function readLyricsfile(raw: string): Lyricsfile | null {
  if (!raw || raw.length > 1000000) return null;
  try {
    const document = parseDocument(raw, { uniqueKeys: true, strict: true });
    if (document.errors.length || document.warnings.length) return null;
    const value = document.toJS({ maxAliasCount: 0 });
    if (value?.version !== "1.0" || !Array.isArray(value.lines ?? []))
      return null;
    const lines = value.lines ?? [];
    if (lines.length > 5000) return null;
    let words = 0;
    for (const line of lines) {
      if (
        typeof line?.text !== "string" ||
        !time(line.start_ms) ||
        (line.end_ms !== undefined &&
          (!time(line.end_ms) || line.end_ms < line.start_ms))
      )
        return null;
      if (line.words !== undefined) {
        if (!Array.isArray(line.words) || (words += line.words.length) > 50000)
          return null;
        for (const word of line.words)
          if (
            typeof word?.text !== "string" ||
            !time(word.start_ms) ||
            (word.end_ms !== undefined &&
              (!time(word.end_ms) || word.end_ms < word.start_ms))
          )
            return null;
      }
    }
    return {
      lines,
      plain: typeof value.plain === "string" ? value.plain : undefined,
      instrumental: value.metadata?.instrumental === true,
    };
  } catch {
    return null;
  }
}
