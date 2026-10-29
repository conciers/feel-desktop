import { afterEach, describe, it, expect, vi } from "vitest";
import {
  findPublicLyrics,
  publicMusicRequest,
  publicLyricsEvents,
} from "./musicServices";
afterEach(() => {
  vi.unstubAllGlobals();
  delete window.feelElectron;
});
describe("independent public music services", () => {
  it("uses source word timings rather than discarding them for line-only LRC", async () => {
    const raw =
      "version: '1.0'\nlines: [{text: Hello, start_ms: 1000, end_ms: 5000, words: [{text: Hello, start_ms: 1000, end_ms: 5000}]}]";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) =>
        url.includes("lrclib.net")
          ? Response.json([
              {
                trackName: "Hello",
                artistName: "Adele",
                duration: 200,
                hasWordSync: true,
                lyricsfile: raw,
                syncedLyrics: "[00:01]Hello",
              },
            ])
          : Response.json({}),
      ),
    );
    const found = await findPublicLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 200000,
    });
    expect(found?.candidate.lyrics.format).toBe("lyricsfile");
    expect(found?.candidate.syncLevel).toBe("word_level");
  });
  it("emits a fast provider before a slower provider finishes", async () => {
    let finish!: (value: null) => void;
    window.feelElectron = {
      getPublicTimedLyrics: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    } as never;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) =>
        url.includes("lrclib.net")
          ? Response.json([
              {
                trackName: "Hello",
                artistName: "Adele",
                duration: 200,
                syncedLyrics: "[00:01]Hello",
              },
            ])
          : Response.json({}),
      ),
    );
    const stream = publicLyricsEvents("id", {
      title: "Hello",
      artist: "Adele",
    });
    await stream.next();
    const first = await stream.next();
    expect(first.value).toMatchObject({
      type: "provider",
      provider: "LRCLIB",
      status: "found",
    });
    finish(null);
    while (!(await stream.next()).done) {}
  });
  it("prefers real word timings and tolerates another provider failing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    window.feelElectron = {
      getPublicTimedLyrics: async () => ({
        content: "<tt>timed</tt>",
        title: "Song",
        artist: "Artist",
      }),
      getPublicNeteaseLyrics: async () => {
        throw new Error("offline");
      },
    } as never;
    const result = await findPublicLyrics({ title: "Song", artist: "Artist" });
    expect(result?.candidate.provider).toBe("AMLL");
    expect(result?.candidate.syncLevel).toBe("word_level");
  });
  it("never forwards account credentials to public Home feeds", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetcher);
    await publicMusicRequest("/v1/explore/popular", async () => ({
      items: [1],
    }));
    const [, options] = fetcher.mock.calls[0];
    expect(options.credentials).toBe("omit");
    expect(options.headers).toBeUndefined();
  });
  it("prefers timed lyrics for the correct recording and rejects a different artist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json([
          {
            trackName: "Hello",
            artistName: "Someone Else",
            duration: 200,
            syncedLyrics: "[00:01.00]Wrong",
          },
          {
            trackName: "Hello",
            artistName: "Adele",
            duration: 200,
            plainLyrics: "Hello",
          },
          {
            trackName: "Hello",
            artistName: "Adele",
            duration: 200,
            syncedLyrics: "[00:01.00]Hello",
          },
        ]),
      ),
    );
    const result = await findPublicLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 200000,
    });
    expect(result?.candidate.lyrics.format).toBe("lrc");
    expect(result?.candidate.lyrics.content).toContain("Hello");
    expect(result?.candidate.syncLevel).toBe("line_level");
  });
  it("falls back to plain text when recording timings are incompatible", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json([
          {
            trackName: "Hello",
            artistName: "Adele",
            duration: 400,
            syncedLyrics: "[00:01.00]Hello",
          },
        ]),
      ),
    );
    const found = await findPublicLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 200000,
    });
    expect(found?.candidate.syncLevel).toBe("plain");
    expect(found?.candidate.lyrics.content).toBe("Hello");
    expect(found?.candidate.lyrics.content).not.toContain("[00:");
  });
  it("returns a completed not-found stream for a genuine miss", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([])));
    const events = [];
    for await (const event of publicLyricsEvents("id", {
      title: "Unknown",
      artist: "Unknown",
    }))
      events.push(event);
    expect(events.at(-1)).toEqual({
      type: "done",
      cached: false,
      status: "not_found",
    });
  });
});
