import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  TEXT_STYLES,
  LYRIC_ANIMATIONS,
  cycleChoice,
} from "../engine/lyricsAppearance";
import { FlatRange } from "@/shared/ui/FlatRange";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { useEffect, useRef } from "react";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { useLyricsStore } from "../store/lyricsStore";
const ViewIcon = ({ mode }: { mode: string }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
  >
    {mode === "split" ? (
      <>
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ) : mode === "artwork" ? (
      <>
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="m3 17 6-6 5 5 3-3 4 4" />
        <circle cx="16" cy="8" r="1" />
      </>
    ) : (
      <>
        <path d="M4 6h16M4 12h16M4 18h11" />
      </>
    )}
  </svg>
);
export function LyricsContextMenu({
  x,
  y,
  onClose,
  onTranslate,
  onClip,
  recording = false,
}: {
  x: number;
  y: number;
  onClose: () => void;
  onTranslate: () => void;
  onClip: () => void;
  recording?: boolean;
}) {
  const uiLabel = useUiLabel();

  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null),
    prefs = usePersonalization(),
    lyrics = useLyricsStore();
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={uiLabel("Customize lyrics")}
      className={
        "feel-lyrics-menu fixed z-[100] w-60 rounded-2xl p-3 text-white flex flex-col gap-3 " +
        SETTINGS_GLASS_SURFACE
      }
      style={{
        left: Math.max(8, Math.min(x, window.innerWidth - 256)),
        top: Math.max(8, Math.min(y, window.innerHeight - 420)),
        maxHeight: "calc(100vh - 16px)",
        overflowY: "auto",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="grid grid-cols-4 border-b border-white/10 pb-2">
        {[26, 32, 40, 48].map((size) => (
          <button
            type="button"
            key={size}
            aria-label={`Lyrics ${size}px`}
            aria-pressed={prefs.lyricsSize === size}
            onClick={() => prefs.patch({ lyricsSize: size })}
            className={`rounded-lg border-0 bg-transparent py-2 cursor-pointer ${prefs.lyricsSize === size ? "text-white" : "text-white/35 hover:text-white"}`}
            style={{ fontSize: 12 + (size - 26) / 3, fontWeight: 700 }}
          >
            A
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 border-b border-white/10 pb-3">
        {["split", "artwork", "lyrics"].map((mode, i) => (
          <button
            type="button"
            key={mode}
            aria-label={
              ["Artwork and lyrics", "Artwork only", "Lyrics only"][i]
            }
            title={["Artwork and lyrics", "Artwork only", "Lyrics only"][i]}
            aria-pressed={prefs.lyricsView === mode}
            onClick={() => prefs.patch({ lyricsView: mode })}
            className={`grid place-items-center p-2 rounded-lg border-0 bg-transparent cursor-pointer ${prefs.lyricsView === mode ? "text-white bg-white/10" : "text-white/35 hover:text-white"}`}
          >
            <ViewIcon mode={mode} />
          </button>
        ))}
      </div>
      {[
        {
          label: "Sync",
          value: prefs.lyricsSync === "lines" ? "By lines" : "By words",
          next: () =>
            prefs.patch({
              lyricsSync: prefs.lyricsSync === "lines" ? "words" : "lines",
            }),
        },
        {
          label: "Text style",
          value: prefs.lyricsTextStyle,
          next: () =>
            prefs.patch({
              lyricsTextStyle: cycleChoice(TEXT_STYLES, prefs.lyricsTextStyle),
            }),
        },
        {
          label: "Animation",
          value: LYRIC_ANIMATIONS.includes(prefs.lyricsAnimation as any)
            ? prefs.lyricsAnimation
            : "Default",
          next: () =>
            prefs.patch({
              lyricsAnimation: cycleChoice(
                LYRIC_ANIMATIONS,
                prefs.lyricsAnimation,
              ),
            }),
        },
      ].map((row) => (
        <div
          key={row.label}
          className="flex items-center justify-between text-xs text-white/45"
        >
          <span>{uiLabel(row.label)}</span>
          <motion.button
            type="button"
            whileTap={reduceMotion ? undefined : { scale: 0.96 }}
            aria-label={uiLabel(row.label) + ": " + uiLabel(row.value)}
            onClick={row.next}
            className="relative inline-flex h-8 min-w-24 items-center justify-end rounded-md border-0 !bg-transparent px-1 text-right font-semibold text-white/85 cursor-pointer transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/35"
          >
            <span className="relative flex h-6 w-full items-center justify-end overflow-hidden">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={row.value}
                  initial={{
                    opacity: 0,
                    y: reduceMotion ? 0 : 5,
                    filter: reduceMotion ? "none" : "blur(3px)",
                  }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{
                    opacity: 0,
                    y: reduceMotion ? 0 : -5,
                    filter: reduceMotion ? "none" : "blur(3px)",
                  }}
                  transition={{
                    duration: reduceMotion ? 0.05 : 0.16,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="block whitespace-nowrap"
                >
                  {uiLabel(row.value)}
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.button>
        </div>
      ))}
      <label className="text-xs text-white/45">
        <UiText id="ce667716547f" />
        <button
          type="button"
          title={uiLabel("Reset timing")}
          className="float-right border-0 bg-transparent text-white cursor-pointer"
          onClick={() => lyrics.resetOffset()}
        >
          {(lyrics.offsetMs / 1000).toFixed(1)}s
        </button>
        <FlatRange
          aria-label={uiLabel("Lyric timing offset")}
          type="range"
          min="-5000"
          max="5000"
          step="100"
          value={Math.max(-5000, Math.min(5000, lyrics.offsetMs))}
          onChange={(e) =>
            lyrics.adjustOffset(Number(e.target.value) - lyrics.offsetMs)
          }
          className="mt-3 w-full"
        />
      </label>
      <button
        type="button"
        disabled={!lyrics.plainLyrics && !lyrics.syncedLines.length}
        onClick={onTranslate}
        className="rounded-xl border-0 bg-white/5 text-white/70 py-3 cursor-pointer hover:bg-white/10 disabled:opacity-30"
      >
        <UiText id="2be17aa181d8" />
      </button>
      <button
        type="button"
        onClick={onClip}
        className="rounded-xl border-0 bg-white/10 text-white py-3 cursor-pointer hover:bg-white/15"
      >
        {recording ? uiLabel("Stop and save clip") : uiLabel("Clip")}
      </button>
    </div>
  );
}
