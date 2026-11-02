import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanLyricsHint,
  findBetterLyrics,
  findBiniLyrics,
  findUnisonLyrics,
} from "./additionalLyrics";
const ttml = `<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="1s" end="4s"><span begin="1s" end="2s">Hello </span><span begin="2s" end="4s">there</span></p><p begin="5s" end="8s">Second line</p></div></body></tt>`;
afterEach(() => vi.unstubAllGlobals());
describe("additional public lyrics sources", () => {
  it("tries the metadata-only Better Lyrics entry when the duration-specific entry is unavailable", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(async (url: string) =>
        new URL(url).searchParams.has("d")
          ? new Response("missing", { status: 401 })
          : Response.json({ ttml }),
      );
    vi.stubGlobal("fetch", fetcher);
    const found = await findBetterLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 10000,
    });
    expect(found?.candidate.syncLevel).toBe("word_level");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("retries Unison metadata lookup when the video is not in its database", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(async (url: string) =>
        new URL(url).searchParams.has("v")
          ? new Response("not found", { status: 404 })
          : Response.json({
              success: true,
              data: {
                song: "Hello",
                artist: "Adele",
                format: "lrc",
                lyrics: "[00:01.00]Hello\n[00:04.00]there",
              },
            }),
      );
    vi.stubGlobal("fetch", fetcher);
    const found = await findUnisonLyrics({
      title: "Hello",
      artist: "Adele",
      trackId: "abcdefghijk",
    });
    expect(found?.candidate.syncLevel).toBe("line_level");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("removes upload labels without stripping recording versions", () => {
    expect(
      cleanLyricsHint({
        title: "Hello (Official Video)",
        artist: "Adele - Topic",
      }),
    ).toMatchObject({ title: "Hello", artist: "Adele" });
    expect(
      cleanLyricsHint({ title: "Hello (Live)", artist: "Adele" }).title,
    ).toBe("Hello (Live)");
  });
  it("reads source word timings from Better Lyrics without sending credentials", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ ttml }));
    vi.stubGlobal("fetch", fetcher);
    const found = await findBetterLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 10000,
    });
    expect(found?.candidate.syncLevel).toBe("word_level");
    expect(found?.candidate.lyrics.format).toBe("ttml");
    expect(fetcher.mock.calls[0][1].credentials).toBe("omit");
    expect(fetcher.mock.calls[0][1].headers).toBeUndefined();
  });
  it("treats authorization errors as a miss and rejects non-lyric markup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("denied", { status: 401 })),
    );
    expect(
      await findBetterLyrics({ title: "Hello", artist: "Adele" }),
    ).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ ttml: "<html>error</html>" })),
    );
    expect(
      await findBetterLyrics({ title: "Hello", artist: "Adele" }),
    ).toBeNull();
  });
  it("checks BiniLyrics metadata and downgrades mismatched recording times to readable text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: URL | string) =>
        String(url).includes("getLyrics")
          ? Response.json({
              results: [
                {
                  track_name: "Hello",
                  artist_name: "Adele",
                  duration: 30,
                  lyricsUrl: "https://lrc.red/s/test.ttml",
                },
              ],
            })
          : new Response(ttml),
      ),
    );
    const found = await findBiniLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 10000,
    });
    expect(found?.candidate.syncLevel).toBe("plain");
    expect(found?.candidate.lyrics.content).toContain("Hello");
    expect(found?.candidate.lyrics.content).not.toContain("<tt");
  });
  it("rejects the wrong artist and arbitrary storage URLs", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        results: [
          {
            track_name: "Hello",
            artist_name: "Adele Tribute",
            lyricsUrl: "https://lrc.red/s/test.ttml",
          },
          {
            track_name: "Hello",
            artist_name: "Adele",
            lyricsUrl: "http://127.0.0.1/private",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    expect(
      await findBiniLyrics({ title: "Hello", artist: "Adele" }),
    ).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("reads exact Unison community lyrics", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          success: true,
          data: {
            song: "Hello",
            artist: "Adele",
            duration: 10,
            format: "lrc",
            lyrics: "[00:01.00]Hello\n[00:04.00]there",
          },
        }),
      ),
    );
    const found = await findUnisonLyrics({
      title: "Hello",
      artist: "Adele",
      durationMs: 10000,
    });
    expect(found?.candidate.syncLevel).toBe("line_level");
    expect(found?.candidate.provider).toBe("Unison");
  });
});
