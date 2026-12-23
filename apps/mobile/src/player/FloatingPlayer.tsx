import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useCoverSrc } from "@/features/covers";
import { useLyricsStore } from "@/features/lyrics";
import { useOverlaySettingsStore } from "@/features/overlay";
import { useCoverAccent } from "@/features/player/hooks/useCoverAccent";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { notify, onNative } from "~/native/host";
import { EASE } from "~/ui/Sheet";

/**
 * The phone's version of the desktop overlay: while music plays, leaving Feel
 * shrinks it to a small window above other apps. Android draws the window and
 * its buttons, this fills it.
 */
export function FloatingPlayer() {
  const { currentTrack, status } = usePlayerState();
  const enabled = useOverlaySettingsStore((state) => state.enabled);
  const auto = useOverlaySettingsStore((state) => state.autoShowOnMinimize);
  const [floating, setFloating] = useState(false);
  const playing = status === "playing" || status === "loading";
  const ready = enabled && auto && playing && currentTrack !== null;

  useEffect(() => onNative("pip", setFloating), []);
  // the window's buttons steer whatever it shows, also music on the computer
  useEffect(
    () =>
      onNative("pip.action", (action: string) => {
        if (action === "nexttrack") void playerEngine.skipNext();
        else if (action === "previoustrack") void playerEngine.skipPrevious();
        else playerEngine.togglePlayPause();
      }),
    [],
  );
  useEffect(() => {
    notify("pip.configure", { enabled: ready || floating, playing });
  }, [ready, floating, playing]);

  if (!floating || !currentTrack) return null;
  return createPortal(<FloatingView />, document.body);
}

function FloatingView() {
  const { currentTrack: track, positionMs, durationMs } = usePlayerState();
  const prefs = usePersonalization();
  const cover = useCoverSrc(track?.coverUrl);
  const accent = useCoverAccent(cover ?? "");
  const lines = useLyricsStore((state) => state.syncedLines);
  const lyricsTrackId = useLyricsStore((state) => state.currentLyricsTrackId);
  const synced = useMemo(() => lines.some((line) => line.timeMs > 0), [lines]);
  if (!track) return null;

  let line = -1;
  if (prefs.overlayLyrics && synced && lyricsTrackId === track.id)
    while (
      line + 1 < lines.length &&
      lines[line + 1]!.timeMs <= positionMs + 150
    )
      line++;
  const lyric = lines[line]?.text.trim();
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;

  return (
    <div
      data-theme="dark"
      className="dark fixed inset-0 z-[9998] flex items-center gap-[4.5vw] overflow-hidden bg-black p-[5vw] text-white"
    >
      {cover && (
        <img
          src={cover}
          alt=""
          className="absolute -inset-[20%] h-[140%] w-[140%] object-cover opacity-50 blur-[9vw]"
        />
      )}
      <span
        className="absolute inset-0 opacity-30"
        style={{ background: accent.accentColorSolid }}
      />
      {prefs.overlayArtwork && cover && (
        <motion.img
          key={cover}
          src={cover}
          alt=""
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="relative aspect-square h-full max-h-[34vw] rounded-[3.4vw] object-cover"
        />
      )}
      <div className="relative flex min-w-0 flex-1 flex-col gap-[1.4vw]">
        <span
          className="line-clamp-2 font-[650] leading-[1.15] tracking-[-0.02em]"
          style={{ fontSize: `${(prefs.overlayFont * 7) / 13}vw` }}
        >
          {track.title}
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={lyric ? line : "artist"}
            initial={{ opacity: 0, y: "30%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "-30%" }}
            transition={{ duration: 0.18, ease: EASE }}
            className="line-clamp-2 text-[5.2vw] leading-[1.25] text-white/70"
          >
            {lyric || (prefs.overlayArtist ? track.artists : "")}
          </motion.span>
        </AnimatePresence>
      </div>
      {prefs.overlayProgress && (
        <span
          className="absolute inset-x-0 bottom-0 h-[1.6vw] origin-left transition-transform duration-500 ease-linear"
          style={{
            background: prefs.overlayAccent,
            transform: `scaleX(${progress})`,
          }}
        />
      )}
    </div>
  );
}
