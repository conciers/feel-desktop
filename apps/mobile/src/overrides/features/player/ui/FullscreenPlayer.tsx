import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { DownLine, More1Fill } from "@mingcute/react";
import { MusicNote } from "@solar-icons/react";
import { ArtistLink } from "@/features/artist";
import { preloadCoverArt, useCoverReady, useCoverSrc } from "@/features/covers";
import SongArtwork from "@/features/covers/ui/SongArtwork";
import { LyricsProviderIsland, useLyricsStore } from "@/features/lyrics";
import { LyricsContextMenu } from "@/features/lyrics/ui/LyricsContextMenu";
import { LyricsTranslation } from "@/features/lyrics/ui/LyricsTranslation";
import { useLyricsClip } from "@/features/lyrics/ui/useLyricsClip";
import { useSongMenuItems } from "@/features/player";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { useKawarpEnabled } from "@/features/player/store/visualModeStore";
import AmbientLayer from "@/features/player/ui/AmbientLayer";
import type { FullscreenPlayerProps } from "@/features/player/ui/FullscreenPlayer";
import { FullscreenTimeline } from "@/features/player/ui/FullscreenTimeline";
import { FullscreenTransportControls } from "@/features/player/ui/FullscreenTransportControls";
import KawarpWrapper from "@/features/player/ui/KawarpWrapper";
import { LikeMorphIcon } from "@/features/player/ui/LikeMorphIcon";
import { VolumePicker } from "@/features/player/ui/VolumePicker";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { CustomVisualizer } from "@/features/settings/ui/CustomVisualizer";
import { useTranslation } from "@/languages";
import { UiText, useUiLabel } from "@/languages/UiText";
import { isLocalTrackId } from "@/shared/media/local";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import type { Track } from "@/shared/types";
import { openDevicePicker, useConnectStore } from "~/connect/connectStore";
import { PlayingBars } from "~/connect/PlayingBars";
import { useLike } from "~/connect/usePlayer";
import { pressFeedback, tapFeedback } from "~/native/haptics";
import { LiveLine } from "~/player/LiveLine";
import { LyricsPane, useLyricsState } from "~/player/LyricsPane";
import { PlayerTools } from "~/player/PlayerTools";
import { EASE } from "~/ui/Sheet";

export type { FullscreenPlayerProps };

const KAWARP_FADE_IN_MS = 600;
const SWIPE_PX = 90;
const MORPH = { type: "spring", stiffness: 300, damping: 32 } as const;

/** controls step back while the listener only reads along */
function useIdle(enabled: boolean, seconds: number): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), seconds * 1000);
    };
    wake();
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", wake);
    };
  }, [enabled, seconds]);
  return enabled && idle;
}

function Backdrop({
  coverUrl,
  trackId,
  effectsReady,
}: {
  coverUrl: string;
  trackId: string | undefined;
  effectsReady: boolean;
}) {
  const prefs = usePersonalization();
  const src = useCoverSrc(coverUrl);
  const warp = useKawarpEnabled() && prefs.fullscreenMotion;
  const [warpShown, setWarpShown] = useState(false);
  useEffect(() => setWarpShown(false), [warp]);
  const onLoad = useCallback(() => {
    setTimeout(() => setWarpShown(true), KAWARP_FADE_IN_MS);
  }, []);
  const onError = useCallback((error: Error) => {
    console.error("kawarp load error:", error);
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      {(src || coverUrl) && !(warp && warpShown) && (
        <img
          src={src || coverUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 h-full w-full scale-[1.4] object-cover blur-[56px] saturate-[1.4]"
        />
      )}
      {effectsReady && warp && (
        <KawarpWrapper src={src} onLoad={onLoad} onError={onError} />
      )}
      <AmbientLayer trackId={trackId} />
      <CustomVisualizer hasCover={Boolean(coverUrl)} />
      <div
        className="absolute inset-0"
        style={{ background: `rgba(0,0,0,${prefs.fullscreenDim / 100})` }}
      />
      <div className="absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-black/55 to-transparent" />
    </div>
  );
}

/** the cover is the skip control: throw it left for next, right for previous */
function Cover({ track, playing }: { track: Track; playing: boolean }) {
  const ready = useCoverReady(track.coverUrl);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-7, 0, 7]);
  const opacity = useTransform(
    x,
    [-300, -120, 0, 120, 300],
    [0, 0.7, 1, 0.7, 0],
  );

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const thrown =
      Math.abs(info.offset.x) > SWIPE_PX || Math.abs(info.velocity.x) > 600;
    if (!thrown) return;
    pressFeedback();
    const direction = info.offset.x < 0 ? -1 : 1;
    void animate(x, direction * 420, { duration: 0.18, ease: "easeIn" }).then(
      () => {
        void (direction < 0
          ? playerEngine.skipNext()
          : playerEngine.skipPrevious());
        x.set(-direction * 260);
        void animate(x, 0, { type: "spring", stiffness: 260, damping: 26 });
      },
    );
  };

  return (
    <motion.div
      drag="x"
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.8}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      style={{ x, rotate, opacity }}
      animate={{ scale: playing ? 1 : 0.88 }}
      transition={{ type: "spring", stiffness: 220, damping: 20 }}
      className="aspect-square h-full max-h-full w-auto max-w-full touch-pan-y"
    >
      <motion.div
        layoutId="phone-player-cover"
        transition={MORPH}
        data-ambient-hole
        style={{ borderRadius: 22 }}
        className={`relative h-full w-full overflow-hidden bg-white/5 shadow-[0_24px_70px_rgb(0_0_0/0.5)] ${
          track.coverUrl && !ready ? "animate-pulse" : ""
        }`}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={track.id}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="absolute inset-0"
          >
            {track.coverUrl ? (
              <SongArtwork
                customScope="player"
                src={track.coverUrl}
                alt={track.title}
                fill
                sizes="92vw"
                priority
                unoptimized
                draggable={false}
                className="object-cover"
              />
            ) : (
              <div className="grid h-full w-full place-items-center text-white/40">
                <MusicNote size={72} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

function TrackLine({ track, onLeave }: { track: Track; onLeave: () => void }) {
  const { t } = useTranslation();
  const { liked, toggle, available } = useLike(track.id);
  return (
    <div className="flex items-center gap-[12px]">
      <div className="min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={track.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.26, ease: EASE }}
          >
            <p className="m-0 truncate font-montserrat text-[22px] font-[700] leading-[28px] tracking-[-0.015em]">
              {track.title}
            </p>
            <p className="m-0 mt-[2px] flex min-w-0 items-center gap-[6px] font-montserrat text-[15px] font-[500] leading-[20px] text-white/65">
              {track.explicit && (
                <span className="inline-grid h-[17px] w-[17px] shrink-0 place-items-center rounded-[5px] bg-white/20 text-[10px] font-[700] text-white">
                  E
                </span>
              )}
              <ArtistLink
                name={track.artists}
                artistId={track.artistId}
                artistList={track.artistList}
                plain={isLocalTrackId(track.id)}
                onNavigate={onLeave}
                className="truncate text-white/65"
              />
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
      {available && (
        <motion.button
          type="button"
          aria-label={liked ? t("common.unlike") : t("common.like")}
          aria-pressed={liked}
          data-feel-heart
          whileTap={{ scale: 0.8 }}
          onClick={() => {
            pressFeedback();
            toggle();
          }}
          className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full border-0 bg-white/10 text-white"
        >
          <LikeMorphIcon liked={liked} size={23} />
        </motion.button>
      )}
    </div>
  );
}

export function FullscreenPlayer({
  effectsReady = true,
  onClose,
}: FullscreenPlayerProps) {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const prefs = usePersonalization();
  const player = usePlayerState();
  const target = useConnectStore((state) => state.target);
  const track = player.currentTrack;
  const trackId = track?.id;
  const nextCoverUrl = player.queue[player.currentIndex + 1]?.coverUrl;
  const coverUrl =
    (prefs.songArtwork && prefs.songArtworkPreview) || track?.coverUrl || "";
  const [lyricsOpen, setLyricsOpen] = useState(prefs.lyricsView === "lyrics");
  const [lyricsMenu, setLyricsMenu] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [translating, setTranslating] = useState(false);
  const clip = useLyricsClip();
  const lyrics = useLyricsState(trackId);
  const drag = useDragControls();
  const surface = useRef<HTMLDivElement>(null);
  const idle = useIdle(
    lyricsOpen && prefs.hideIdleControls && !lyricsMenu && !translating,
    prefs.idleSeconds,
  );
  const playing = player.status === "playing" || player.status === "loading";

  // the lyrics menu can switch the view as well, the way it does on desktop
  const lyricsView = prefs.lyricsView;
  useEffect(() => setLyricsOpen(lyricsView === "lyrics"), [lyricsView]);

  useEffect(() => {
    void preloadCoverArt(coverUrl);
    void preloadCoverArt(nextCoverUrl);
  }, [coverUrl, nextCoverUrl]);

  const menuItems = useSongMenuItems({
    id: trackId,
    title: track?.title ?? "",
    artists: track?.artists ?? "",
    coverUrl: track?.coverUrl ?? "",
    durationMs: track?.durationMs,
    searchType: "track",
  });

  if (!track) return null;

  const toggleLyrics = () => {
    setLyricsOpen((open) => {
      prefs.patch({ lyricsView: open ? "split" : "lyrics" });
      return !open;
    });
  };
  const startDrag = (event: React.PointerEvent) => drag.start(event);
  const openLyricsMenu = (event: ReactMouseEvent) => {
    event.preventDefault();
    setLyricsMenu({ x: event.clientX, y: event.clientY });
  };

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="phone-player">
        <motion.div
          ref={surface}
          data-theme="dark"
          data-view={lyricsOpen ? "lyrics" : "artwork"}
          data-idle={idle}
          drag="y"
          dragControls={drag}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 1 }}
          onDragEnd={(_, info) => {
            const height = surface.current?.offsetHeight ?? 800;
            if (info.velocity.y > 520 || info.offset.y > height * 0.24)
              onClose();
          }}
          className="feel-fullscreen feel-phone-player dark relative flex h-full w-full flex-col overflow-hidden bg-black text-white"
          onContextMenu={openLyricsMenu}
        >
          <Backdrop
            coverUrl={coverUrl}
            trackId={trackId}
            effectsReady={effectsReady}
          />

          <header
            onPointerDown={startDrag}
            className="fullscreen-controls relative z-10 flex shrink-0 touch-none items-center justify-between px-[14px] pb-[6px] pt-[calc(var(--safe-top)+8px)]"
          >
            <button
              type="button"
              aria-label={t("player.close_fullscreen")}
              onClick={onClose}
              className="grid h-[44px] w-[44px] place-items-center border-0 bg-transparent text-white/85 active:scale-90"
            >
              <DownLine size={25} />
            </button>
            <button
              type="button"
              onClick={() => {
                tapFeedback();
                openDevicePicker(true);
              }}
              className={`flex h-[34px] min-w-0 items-center gap-[8px] rounded-full border-0 px-[15px] text-[13px] font-[600] active:scale-95 ${
                target
                  ? "bg-emerald-400/20 text-emerald-300"
                  : "bg-white/10 text-white/75"
              }`}
            >
              <PlayingBars paused={player.status !== "playing"} />
              <span className="truncate">
                {target ? target.name : uiLabel("This phone")}
              </span>
            </button>
            <DropdownMenu
              trigger={
                <button
                  type="button"
                  aria-label={uiLabel("More")}
                  className="grid h-[44px] w-[44px] place-items-center border-0 bg-transparent text-white/85 active:scale-90"
                >
                  <More1Fill size={24} />
                </button>
              }
              items={menuItems}
            />
          </header>

          <div className="relative z-10 min-h-0 flex-1">
            <AnimatePresence initial={false} mode="popLayout">
              {lyricsOpen ? (
                <motion.section
                  key="lyrics"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="absolute inset-0 flex flex-col"
                >
                  <button
                    type="button"
                    onClick={toggleLyrics}
                    className="flex shrink-0 items-center gap-[12px] border-0 bg-transparent px-[22px] pb-[8px] pt-[4px] text-left text-white"
                  >
                    <motion.span
                      layoutId="phone-player-cover"
                      transition={MORPH}
                      style={{ borderRadius: 12 }}
                      className="relative block h-[48px] w-[48px] shrink-0 overflow-hidden bg-white/5"
                    >
                      <SongArtwork
                        customScope="player"
                        src={track.coverUrl}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </motion.span>
                    <span className="min-w-0">
                      <span className="block truncate font-montserrat text-[16px] font-[700]">
                        {track.title}
                      </span>
                      <span className="block truncate font-montserrat text-[13px] font-[500] text-white/60">
                        {track.artists}
                      </span>
                    </span>
                  </button>
                  <div className="relative min-h-0 flex-1">
                    <LyricsPane trackId={trackId} />
                  </div>
                  {lyrics.synced && (
                    <div className="fullscreen-controls relative flex justify-center pb-[2px] pt-[6px]">
                      <LyricsProviderIsland />
                    </div>
                  )}
                </motion.section>
              ) : (
                <motion.section
                  key="artwork"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="absolute inset-0 flex flex-col px-[26px]"
                >
                  <div className="grid min-h-0 flex-1 place-items-center py-[14px] [container-type:size]">
                    <div className="h-[min(100cqw,100cqh)] w-[min(100cqw,100cqh)]">
                      <Cover track={track} playing={playing} />
                    </div>
                  </div>
                  {prefs.lyricsView !== "artwork" && (
                    <LiveLine onOpen={toggleLyrics} />
                  )}
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          <footer className="fullscreen-controls relative z-10 shrink-0 px-[26px] pb-[calc(var(--safe-bottom)+10px)] pt-[10px]">
            <AnimatePresence initial={false}>
              {!lyricsOpen && (
                <motion.div
                  key="track"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                  className="overflow-hidden"
                >
                  <div className="pb-[14px]">
                    <TrackLine track={track} onLeave={onClose} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <FullscreenTimeline />
            <div className="feel-phone-transport my-[10px]">
              <FullscreenTransportControls />
            </div>
            <VolumePicker
              fillColor="#ffffff"
              iconClassName="text-white/60"
              className="mb-[8px] w-full"
            />
            <PlayerTools
              lyricsOpen={lyricsOpen}
              onLyricsToggle={toggleLyrics}
            />
          </footer>

          {translating && (
            <LyricsTranslation
              key={trackId}
              text={
                useLyricsStore.getState().plainLyrics ||
                useLyricsStore
                  .getState()
                  .syncedLines.map((line) => line.text)
                  .join("\n")
              }
              onClose={() => setTranslating(false)}
            />
          )}
          {clip.recording && (
            <button
              type="button"
              onClick={() => void clip.toggle()}
              className="absolute right-[18px] top-[calc(var(--safe-top)+58px)] z-[101] rounded-full border-0 bg-red-500/85 px-[16px] py-[9px] text-[14px] text-white"
            >
              <UiText id="f097f5f48213" />
            </button>
          )}
          {clip.error && (
            <p
              role="status"
              className="absolute inset-x-[26px] top-[calc(var(--safe-top)+62px)] z-[101] text-center text-[14px] text-white/80"
            >
              {clip.error}
            </p>
          )}
          {lyricsMenu && (
            <LyricsContextMenu
              x={lyricsMenu.x}
              y={lyricsMenu.y}
              onClose={() => setLyricsMenu(null)}
              onTranslate={() => {
                setTranslating(true);
                setLyricsMenu(null);
              }}
              onClip={() => void clip.toggle()}
              recording={clip.recording}
            />
          )}
        </motion.div>
      </LayoutGroup>
    </MotionConfig>
  );
}

export default function PlayerPage() {
  const navigate = useNavigate();
  return (
    <div className="absolute inset-0 z-[70]">
      <FullscreenPlayer onClose={() => navigate(-1)} />
    </div>
  );
}
