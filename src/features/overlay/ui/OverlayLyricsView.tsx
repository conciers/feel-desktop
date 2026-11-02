import { setLyricDotsPlaying } from "@/features/lyrics/engine/lyricDots";
import { createElement, useEffect, useMemo, useRef } from "react";
import "@braccato/core/element";
import "@braccato/core/styles/variables.css";
import "@braccato/core/styles/lyrics.css";
import "@braccato/core/styles/stage.css";
import "@braccato/core/styles/instrumental.css";
import { braccatoThemeCss } from "@/features/lyrics/engine/braccatoTheme";
import type { OverlayStatePayload } from "../contracts";

/** Same karaoke renderer as fullscreen, driven by the main player's shared clock. */
export function OverlayLyricsView({
  lines,
  plainLyrics,
  positionMs,
  playing,
  playbackRate = 1,
}: {
  lines: OverlayStatePayload["lyrics"];
  plainLyrics?: string | null;
  positionMs: number;
  playing: boolean;
  playbackRate?: number;
}) {
  const ref = useRef<any>(null);
  const lyrics = useMemo(
    () =>
      (lines || []).map((line, index) => ({
        words: line.text,
        startTimeMs: line.timeMs,
        durationMs:
          line.durationMs ||
          Math.max(
            1,
            (lines?.[index + 1]?.timeMs ?? line.timeMs + 4000) - line.timeMs,
          ),
        parts: line.words?.map((w) => ({
          words: w.text,
          startTimeMs: w.timeMs,
          durationMs: Math.max(1, w.endMs - w.timeMs),
        })),
      })),
    [lines],
  );
  useEffect(() => {
    if (!ref.current) return;
    ref.current.theme =
      braccatoThemeCss +
      `
      .blyrics-container { --blyrics-font-size: clamp(18px, 7vw, 30px); --blyrics-padding: 0px; }
      .blyrics-container > div { opacity: .3; filter: blur(1px); transition: opacity .3s, filter .3s; }
      .blyrics-container > div.blyrics--active, .blyrics-container > div:has(.blyrics--active) { opacity: 1; filter: none; }
    `;
    ref.current.lyrics = lyrics;
  }, [lyrics]);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.tickOptions = {
      playbackRate: playbackRate > 0 ? playbackRate : 1,
    };
    setLyricDotsPlaying(ref.current, playing);
    ref.current.playing = playing;
    ref.current.currentTime = positionMs / 1000;
  }, [positionMs, playing, playbackRate, lyrics]);
  if (
    !lyrics.length ||
    !lyrics.some((line) => line.startTimeMs > 0 || line.parts?.length)
  )
    if (plainLyrics)
      return (
        <div
          className="relative flex-1 min-h-0 overflow-y-auto px-1 py-2 text-[16px] leading-[1.65] text-white/85"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          <p className="mb-4 text-[10px] font-medium tracking-wide text-white/45">
            Unsynced lyrics · Scroll to read
          </p>
          <div className="flex flex-col gap-5">
            {plainLyrics
              .replace(/\r\n?/g, "\n")
              .trim()
              .split(/\n\s*\n/)
              .map((verse, index) => (
                <p
                  key={index}
                  dir="auto"
                  className="m-0 whitespace-pre-line break-words font-medium"
                >
                  {verse}
                </p>
              ))}
          </div>
        </div>
      );
  if (!lyrics.length)
    return (
      <p className="relative text-sm text-white/50">
        Lyrics appear here when available.
      </p>
    );
  return createElement("braccato-lyrics", {
    ref,
    layout: "stage",
    className:
      "relative block flex-1 min-h-0 w-full overflow-hidden pointer-events-none",
    style: { color: "white" },
  });
}
