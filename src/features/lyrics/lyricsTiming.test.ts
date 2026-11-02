import { describe, expect, it } from "vitest";
import { parseRawLyrics } from "./engine/lyricsParser";

describe("karaoke timing", () => {
  it("preserves exact Lyricsfile word ends, including gaps after a held word", () => {
    const raw = `version: '1.0'
metadata: {title: Test, artist: Test}
lines:
  - text: Hello world
    start_ms: 1000
    end_ms: 9000
    words:
      - {text: 'Hello ', start_ms: 1000, end_ms: 6000}
      - {text: world, start_ms: 7000, end_ms: 9000}
`;
    const parsed = parseRawLyrics(raw, "lyricsfile", 10000);
    expect(
      parsed.syncedLines
        .find((l) => !l.isInstrumental)
        ?.words?.map((w) => [w.timeMs, w.endMs]),
    ).toEqual([
      [1000, 6000],
      [7000, 9000],
    ]);
  });
  it("keeps relative richsync offsets relative during long phrases", () => {
    const parsed = parseRawLyrics(
      JSON.stringify([
        {
          ts: 1,
          te: 9,
          l: [
            { c: "hello ", o: 0 },
            { c: "world", o: 4 },
          ],
        },
      ]),
      "richsync",
      10000,
    );
    expect(
      parsed.syncedLines
        .find((l) => !l.isInstrumental)
        ?.words?.map((w) => [w.timeMs, w.endMs]),
    ).toEqual([
      [1000, 5000],
      [5000, 9000],
    ]);
  });
  it("gives line-only lyrics successive word intervals instead of simultaneous highlights", () => {
    const parsed = parseRawLyrics(
      "[00:01.00]Hello world\n[00:05.00]Again",
      "lrc",
      8000,
    );
    const words = parsed.syncedLines.find((l) => !l.isInstrumental)?.words!;
    expect(words).toHaveLength(2);
    expect(words[0].timeMs).toBe(1000);
    expect(words[0].endMs).toBe(words[1].timeMs);
    expect(words[1].endMs).toBeLessThanOrEqual(5000);
  });
  it("keeps a held word spread over its real source duration", () => {
    const parsed = parseRawLyrics(
      JSON.stringify([{ ts: 2, te: 10, l: [{ c: "hello", o: 0 }] }]),
      "richsync",
      12000,
    );
    expect(
      parsed.syncedLines.find((l) => !l.isInstrumental)?.words?.[0],
    ).toMatchObject({
      timeMs: 2000,
      endMs: 10000,
    });
  });
});

describe("instrumental pauses", () => {
  it("marks two-second TTML gaps without stretching the preceding lyric", () => {
    const p = parseRawLyrics(
      '<tt xmlns="http://www.w3.org/ns/ttml"><body dur="12s"><div><p begin="1s" end="3s">One</p><p begin="6s" end="9s">Two</p></div></body></tt>',
      "ttml",
      12000,
    );
    expect(
      p.syncedLines.some(
        (l) => l.isInstrumental && l.timeMs === 3000 && l.durationMs === 3000,
      ),
    ).toBe(true);
    expect(
      p.syncedLines.find((l) => l.text === "One")?.words?.at(-1)?.endMs,
    ).toBeLessThanOrEqual(3000);
    expect(p.plainLyrics).toBe("One\nTwo");
  });
  it("preserves untimed text without fabricating beat indicators", () => {
    const p = parseRawLyrics("One\nTwo", "plain", 100000);
    expect(p.syncedLines.some((l) => l.isInstrumental)).toBe(false);
  });
});
