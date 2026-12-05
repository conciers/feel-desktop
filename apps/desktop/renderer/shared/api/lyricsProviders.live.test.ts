import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
const wiring = vi.hoisted(() => ({
  handlers: new Map<string, (...args: any[]) => Promise<any>>(),
}));
vi.mock("electron", () => ({
  ipcMain: { handle: (name: string, fn: any) => wiring.handlers.set(name, fn) },
}));
import { registerLyricsProvider } from "../../../electron/lyrics-provider";
import { publicLyricsEvents } from "./musicServices";
import { parseRawLyrics } from "@/features/lyrics/engine/lyricsParser";

describe.skipIf(process.env.FEEL_LIVE_LYRICS !== "1")(
  "live public lyric provider matrix",
  () => {
    it("checks real metadata matches and parsable timings without account credentials", async () => {
      const sender = {};
      registerLyricsProvider(() => ({ webContents: sender }) as any);
      window.feelElectron = {
        getPublicTimedLyrics: (hint: { title: string; artist: string }) =>
          wiring.handlers.get("lyrics:public-timed")!({ sender }, hint),
        getPublicNeteaseLyrics: (hint: {
          title: string;
          artist: string;
          durationMs?: number;
        }) => wiring.handlers.get("lyrics:public-netease")!({ sender }, hint),
      } as any;
      const samples = [
        { title: "Hello", artist: "Adele", durationMs: 295000 },
        { title: "Blinding Lights", artist: "The Weeknd", durationMs: 200000 },
        { title: "Hello Dust Town", artist: "FUZI" },
        {
          title: "never the same",
          artist: "requiem for you",
          durationMs: 109000,
        },
      ];
      const report = [];
      for (const hint of samples) {
        const providers = [];
        for await (const event of publicLyricsEvents("live-check", hint)) {
          if (event.type !== "provider" || event.status !== "found") continue;
          const parsed = parseRawLyrics(
            event.candidate.lyrics.content,
            event.candidate.lyrics.format,
            hint.durationMs,
          );
          const words = parsed.syncedLines.flatMap((line) => line.words || []);
          expect(
            parsed.plainLyrics?.length || parsed.syncedLines.length,
          ).toBeGreaterThan(0);
          expect(
            words.every(
              (word) =>
                Number.isFinite(word.timeMs) && word.endMs >= word.timeMs,
            ),
          ).toBe(true);
          providers.push({
            provider: event.provider,
            sync: event.syncLevel,
            lines: parsed.syncedLines.length,
            words: words.length,
            matched: event.candidate.matchedTrack,
          });
        }
        report.push({ ...hint, providers });
      }
      fs.writeFileSync(
        "D:/Feel-build/lyrics-live-0.2.16.json",
        JSON.stringify(report, null, 2),
      );
      console.log(JSON.stringify(report));
      expect(report[0].providers.some((p) => p.provider === "LRCLIB")).toBe(
        true,
      );
      expect(
        report[2].providers.some(
          (p) => p.provider === "AMLL" && p.sync === "word_level",
        ),
      ).toBe(true);
      delete window.feelElectron;
    }, 120000);
  },
);
