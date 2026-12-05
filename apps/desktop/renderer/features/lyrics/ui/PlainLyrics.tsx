import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { buildLyricsAppearance } from "../engine/lyricsAppearance";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { memo, useEffect, useRef, useState } from "react";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
export const PlainLyrics = memo(function PlainLyrics({
  text,
  fontSize = 32,
}: {
  text: string;
  fontSize?: number;
}) {
  const uiLabel = useUiLabel();

  const blur = usePersonalization((s) => s.lyricsBlur);
  const textStyle = usePersonalization((s) => s.lyricsTextStyle),
    animation = usePersonalization((s) => s.lyricsAnimation),
    playing = usePlayerStore((s) => s.status === "playing");
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const [focused, setFocused] = useState(0);
  const lines = text.replace(/\r\n?/g, "\n").trim().split("\n");
  useEffect(() => {
    setFocused(0);
    container.current?.scrollTo({ top: 0 });
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [text]);
  const followScroll = () => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const el = container.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const middle = rect.top + rect.height * 0.4;
      let nearest = 0,
        distance = Infinity;
      el.querySelectorAll<HTMLElement>("[data-plain-line]").forEach((line) => {
        const r = line.getBoundingClientRect();
        const gap = Math.abs(r.top + r.height / 2 - middle);
        if (gap < distance) {
          distance = gap;
          nearest = Number(line.dataset.plainLine);
        }
      });
      setFocused(nearest);
    });
  };
  return (
    <div
      className="absolute inset-0 feel-plain-lyrics"
      style={
        {
          "--feel-dots-play-state": playing ? "running" : "paused",
        } as React.CSSProperties
      }
    >
      <style>
        {buildLyricsAppearance(fontSize, textStyle, animation, blur)}
      </style>
      <span className="pointer-events-none absolute right-6 top-3 z-10 text-[10px] font-medium tracking-wide text-white/40">
        <UiText id="f09a603e1069" />
      </span>
      <div
        ref={container}
        role="region"
        aria-label={uiLabel("Unsynchronized lyrics")}
        tabIndex={0}
        onScroll={followScroll}
        className="h-full overflow-y-auto overscroll-contain px-5 outline-none sm:px-8"
        style={{
          maskImage:
            "linear-gradient(transparent, black 12%, black 85%, transparent)",
          fontFamily: "var(--font-montserrat-family), system-ui, sans-serif",
        }}
      >
        <div
          className="mx-auto w-full max-w-[760px] pb-[40vh] pt-[30vh]"
          style={{ fontSize: Math.max(20, Math.min(64, fontSize)) }}
        >
          {lines.map((line, i) =>
            line.trim() ? (
              <p
                key={i}
                data-plain-line={i}
                data-active={i === focused}
                dir="auto"
                className="feel-plain-line m-0 break-words py-3 font-semibold leading-[1.4] tracking-[-0.025em] transition-[filter,opacity] duration-300 motion-reduce:transition-none"
              >
                {line}
              </p>
            ) : (
              <div key={i} className="h-8" aria-hidden="true" />
            ),
          )}
        </div>
      </div>
    </div>
  );
});
