import { describe, expect, it } from "vitest";
import fs from "node:fs";
import {
  findBetterLyrics,
  findBiniLyrics,
  findUnisonLyrics,
} from "./additionalLyrics";
import { parseRawLyrics } from "@/features/lyrics/engine/lyricsParser";
describe.skipIf(process.env.FEEL_LIVE_LYRICS !== "1")(
  "live expanded lyrics",
  () => {
    it("fetches and parses a varied catalogue without account credentials", async () => {
      const samples = [
        { title: "Hello", artist: "Adele", durationMs: 295000 },
        { title: "Blinding Lights", artist: "The Weeknd", durationMs: 200000 },
        { title: "bad guy", artist: "Billie Eilish", durationMs: 194000 },
        { title: "No Surprises", artist: "Radiohead", durationMs: 229000 },
        {
          title: "never the same",
          artist: "requiem for you",
          durationMs: 109000,
        },
        { title: "Hello Dust Town", artist: "FUZI" },
        {
          title: "My Love Mine All Mine",
          artist: "Mitski",
          durationMs: 137000,
        },
        { title: "Not Like Us", artist: "Kendrick Lamar", durationMs: 274000 },
      ];
      const report = [];
      for (const hint of samples) {
        const all = await Promise.allSettled([
          findBetterLyrics(hint),
          findBiniLyrics(hint),
          findUnisonLyrics(hint),
        ]);
        const sources = all.flatMap((r) =>
          r.status === "fulfilled" && r.value ? [r.value] : [],
        );
        const providers = sources.map((r) => {
          const p = parseRawLyrics(
            r.candidate.lyrics.content,
            r.candidate.lyrics.format,
            hint.durationMs,
          );
          expect(p.syncedLines.length || p.plainLyrics?.length).toBeGreaterThan(
            0,
          );
          return {
            provider: r.provider,
            sync: r.candidate.syncLevel,
            lines: p.syncedLines.length,
            words: p.syncedLines.flatMap((l) => l.words || []).length,
          };
        });
        report.push({ ...hint, providers });
      }
      fs.writeFileSync(
        "D:/Feel-build/lyrics-expanded-0.2.47.json",
        JSON.stringify(report, null, 2),
      );
      console.log(JSON.stringify(report));
      expect(
        report.filter((r) => r.providers.length).length,
      ).toBeGreaterThanOrEqual(4);
      expect(
        report.some((r) =>
          r.providers.some((p) => p.provider === "BiniLyrics"),
        ),
      ).toBe(true);
      expect(
        report.some((r) =>
          r.providers.some(
            (p) => p.provider === "Better Lyrics" && p.sync === "word_level",
          ),
        ),
      ).toBe(true);
    }, 180000);
  },
);
