import { memo, useRef } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { SkipNext } from "@solar-icons/react";
import { CellphoneLine, ComputerFill } from "@mingcute/react";
import { useTheme } from "next-themes";
import SongArtwork from "@/features/covers/ui/SongArtwork";
import { useCoverReady } from "@/features/covers";
import type { MiniPlayerProps } from "@/features/player/ui/MiniPlayer";
import { useCoverAccent } from "@/features/player/hooks/useCoverAccent";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { playerEngine } from "@/features/player/engine/playerEngine";
import {
  ICON_PAUSE,
  ICON_PLAY,
  PlayerMorphIcon,
} from "@/features/player/ui/morphPlayerIcons";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { useTranslation } from "@/languages";
import { useUiLabel } from "@/languages/UiText";
import { openDevicePicker, useConnectStore } from "~/connect/connectStore";
import { PlayingBars } from "~/connect/PlayingBars";
import { pressFeedback, tapFeedback } from "~/native/haptics";
import { EASE } from "~/ui/Sheet";

export type { MiniPlayerProps };

const THROW_PX = 74;

function MiniPlayer({ onFullscreenOpen }: MiniPlayerProps) {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const player = usePlayerState();
  const prefs = usePersonalization();
  const target = useConnectStore((state) => state.target);
  const hasDevices = useConnectStore((state) => state.devices.length > 0);
  const isLight = useTheme().resolvedTheme === "light";
  const track = player.currentTrack;
  const coverUrl =
    (prefs.songArtwork && prefs.songArtworkPreview) || track?.coverUrl || "";
  const coverReady = useCoverReady(coverUrl);
  const { accentColor, accentColorSolid } = useCoverAccent(coverUrl, isLight);
  const x = useMotionValue(0);
  const fade = useTransform(x, [-140, 0, 140], [0.2, 1, 0.2]);
  const dragged = useRef(false);

  const duration = player.durationMs || track?.durationMs || 0;
  const progress =
    duration > 0 ? Math.min(1, Math.max(0, player.positionMs / duration)) : 0;
  const playing = player.status === "playing";
  const loading = player.status === "loading";

  const onDragEnd = (_: unknown, info: PanInfo) => {
    // the click that ends a drag comes right after this
    setTimeout(() => {
      dragged.current = false;
    });
    const { x: dx, y: dy } = info.offset;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy < -26 || info.velocity.y < -420) onFullscreenOpen?.();
      return;
    }
    const thrown = Math.abs(dx) > THROW_PX || Math.abs(info.velocity.x) > 520;
    if (!thrown) return void animate(x, 0, { duration: 0.2 });
    pressFeedback();
    const direction = dx < 0 ? -1 : 1;
    void animate(x, direction * 160, { duration: 0.12 }).then(() => {
      void (direction < 0
        ? playerEngine.skipNext()
        : playerEngine.skipPrevious());
      x.set(-direction * 90);
      void animate(x, 0, { type: "spring", stiffness: 420, damping: 32 });
    });
  };

  return (
    <div
      data-no-hold
      className="relative h-[62px] overflow-hidden rounded-[22px]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 origin-left transition-[transform,background-color] duration-500 ease-linear"
        style={{ transform: `scaleX(${progress})`, backgroundColor: accentColor }}
      />
      <span
        aria-hidden="true"
        className="absolute bottom-0 left-0 h-[2px] w-full origin-left transition-[transform,background-color] duration-500 ease-linear"
        style={{
          transform: `scaleX(${progress})`,
          backgroundColor: accentColorSolid,
        }}
      />
      <div className="relative flex h-full items-center gap-[4px] pl-[9px] pr-[6px]">
        <motion.button
          type="button"
          aria-label={t("player.open_fullscreen")}
          className="flex min-w-0 flex-1 touch-none items-center gap-[11px] border-0 bg-transparent p-0 text-left"
          style={{ x, opacity: fade }}
          drag
          dragDirectionLock
          dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
          dragElastic={{ left: 0.7, right: 0.7, top: 0.25, bottom: 0.05 }}
          dragMomentum={false}
          onDragStart={() => {
            dragged.current = true;
          }}
          onDragEnd={onDragEnd}
          onClick={() => {
            if (dragged.current) return;
            tapFeedback();
            onFullscreenOpen?.();
          }}
        >
          <motion.span
            animate={{ scale: playing ? 1 : 0.92 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className={`relative block h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[12px] bg-bg-elevated ${
              coverUrl && !coverReady ? "animate-pulse" : ""
            }`}
          >
            <SongArtwork
              customScope="player"
              key={coverUrl}
              src={coverUrl}
              alt=""
              width={44}
              height={44}
              priority
              draggable={false}
              className="h-[44px] w-[44px] object-cover"
            />
          </motion.span>
          <span className="relative min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={track?.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="block min-w-0"
              >
                <span className="block truncate text-[14.5px] font-[600] leading-[19px] tracking-tight text-text-primary">
                  {track?.title}
                </span>
                {target ? (
                  <span className="flex items-center gap-[6px] text-[12px] font-[550] leading-[16px] text-emerald-600 dark:text-emerald-400">
                    <PlayingBars paused={!playing} />
                    <span className="truncate">
                      {uiLabel("Playing on")} {target.name}
                    </span>
                  </span>
                ) : (
                  <span className="block truncate text-[12.5px] leading-[16px] text-text-secondary">
                    {track?.artists}
                  </span>
                )}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.button>
        {(hasDevices || target) && (
          <button
            type="button"
            aria-label={uiLabel("Choose where to play")}
            onClick={() => {
              tapFeedback();
              openDevicePicker(true);
            }}
            className={`grid h-[44px] w-[38px] shrink-0 place-items-center border-0 bg-transparent p-0 active:scale-90 ${
              target
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-text-tertiary"
            }`}
          >
            {target ? <ComputerFill size={20} /> : <CellphoneLine size={20} />}
          </button>
        )}
        <motion.button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          whileTap={{ scale: 0.84 }}
          onClick={() => {
            tapFeedback();
            void playerEngine.togglePlayPause();
          }}
          className="relative grid h-[44px] w-[42px] shrink-0 place-items-center border-0 bg-transparent p-0 text-text-primary"
        >
          <span className={loading ? "opacity-0" : ""}>
            <PlayerMorphIcon icon={playing ? ICON_PAUSE : ICON_PLAY} size={24} />
          </span>
          {loading && (
            <span
              aria-label={uiLabel("Loading playback")}
              className="absolute h-[20px] w-[20px] animate-spin rounded-full border-2 border-current border-t-transparent"
            />
          )}
        </motion.button>
        <motion.button
          type="button"
          aria-label={uiLabel("Next track")}
          whileTap={{ scale: 0.84, x: 3 }}
          onClick={() => {
            tapFeedback();
            void playerEngine.skipNext();
          }}
          className="grid h-[44px] w-[38px] shrink-0 place-items-center border-0 bg-transparent p-0 text-text-primary"
        >
          <SkipNext size={21} weight="Bold" />
        </motion.button>
      </div>
    </div>
  );
}

export default memo(MiniPlayer);
