import { useEffect, useRef } from "react";

import { usePersonalization } from "@/features/settings/store/personalizationStore";

import { useLyricsStore } from "../store/lyricsStore";

export function LyricsContextMenu({
  x,

  y,

  onClose,
}: {
  x: number;

  y: number;

  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    prefs = usePersonalization(),
    lyrics = useLyricsStore();

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };

    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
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

      aria-label="Customize lyrics"

      className="feel-glass fixed z-[100] w-64 rounded-2xl p-4 text-white shadow-2xl flex flex-col gap-4"

      style={{
        left: Math.max(8, Math.min(x, window.innerWidth - 272)),

        top: Math.max(8, Math.min(y, window.innerHeight - 430)),
      }}

      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="grid grid-cols-4 gap-2 border-b border-white/10 pb-3">
        {[26, 32, 40, 48].map((size) => (
          <button
            type="button"
            aria-label={`Lyrics ${size}px`}
            key={size}
            onClick={() => prefs.patch({ lyricsSize: size })}
            className={`rounded-lg border-0 bg-transparent py-2 cursor-pointer transition-colors ${prefs.lyricsSize === size ? "text-white bg-white/10" : "text-white/35 hover:text-white"}`}
            style={{ fontSize: 14 + (size - 26) / 3, fontWeight: 700 }}
          >
            A
          </button>
        ))}
      </div>

      <label className="flex justify-between items-center text-xs text-white/50">
        Sync
        <select
          aria-label="Lyrics provider and synchronization"
          value={lyrics.activeProvider || ""}
          onChange={(e) => lyrics.selectProvider(e.target.value)}
          className="bg-transparent border-0 text-white text-right max-w-40"
        >
          {lyrics.availableProviders.length ? (
            lyrics.availableProviders.map((p) => (
              <option
                className="bg-neutral-900"
                key={p.provider}
                value={p.provider}
              >
                {p.provider} · {p.syncLevel.replaceAll("_", " ")}
              </option>
            ))
          ) : (
            <option value="">Unavailable</option>
          )}
        </select>
      </label>

      <label className="flex justify-between items-center text-xs text-white/50">
        Text style
        <select
          aria-label="Lyric text style"
          value={prefs.lyricsBlur ? "blur" : "clear"}
          onChange={(e) =>
            prefs.patch({ lyricsBlur: e.target.value === "blur" ? 4 : 0 })
          }
          className="bg-transparent border-0 text-white"
        >
          <option className="bg-neutral-900" value="blur">
            Blur
          </option>
          <option className="bg-neutral-900" value="clear">
            Clear
          </option>
        </select>
      </label>

      <label className="text-xs text-white/50">
        Inactive blur{" "}
        <span className="float-right text-white">{prefs.lyricsBlur}px</span>
        <input
          aria-label="Inactive lyric blur"
          type="range"
          min="0"
          max="10"
          step="0.5"
          value={prefs.lyricsBlur}
          onChange={(e) => prefs.patch({ lyricsBlur: Number(e.target.value) })}
          className="w-full mt-3 accent-white"
        />
      </label>

      <label className="flex justify-between text-xs text-white/50">
        Animation
        <select
          aria-label="Lyric animation"
          value={prefs.lyricsAnimation}
          onChange={(e) => prefs.patch({ lyricsAnimation: e.target.value })}
          className="bg-transparent border-0 text-white"
        >
          <option className="bg-neutral-900" value="smooth">
            Smooth
          </option>
          <option className="bg-neutral-900" value="minimal">
            Minimal
          </option>
        </select>
      </label>

      <label className="text-xs text-white/50">
        Offset{" "}
        <button
          type="button"
          title="Reset timing"
          className="float-right bg-transparent border-0 text-white cursor-pointer"
          onClick={() => lyrics.resetOffset()}
        >
          {lyrics.offsetMs}ms
        </button>
        <input
          aria-label="Lyric timing offset"
          type="range"
          min="-5000"
          max="5000"
          step="100"
          value={Math.max(-5000, Math.min(5000, lyrics.offsetMs))}
          onChange={(e) =>
            lyrics.adjustOffset(Number(e.target.value) - lyrics.offsetMs)
          }
          className="w-full mt-3 accent-white"
        />
      </label>

      <button
        type="button"
        disabled={!lyrics.plainLyrics && !lyrics.syncedLines.length}
        onClick={() =>
          void navigator.clipboard.writeText(
            lyrics.plainLyrics ||
              lyrics.syncedLines.map((l) => l.text).join("\n"),
          )
        }
        className="w-full rounded-xl bg-white/10 border-0 text-white py-3 cursor-pointer disabled:opacity-30"
      >
        Copy lyrics
      </button>
    </div>
  );
}
