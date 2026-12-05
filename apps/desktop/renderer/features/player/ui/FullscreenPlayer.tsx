import { UiText } from "@/languages/UiText";
import { CustomVisualizer } from "@/features/settings/ui/CustomVisualizer";
import { buildLyricsAppearance } from "@/features/lyrics/engine/lyricsAppearance";
import { LyricsTranslation } from "@/features/lyrics/ui/LyricsTranslation";
import { useLyricsClip } from "@/features/lyrics/ui/useLyricsClip";
import { LyricsContextMenu } from "@/features/lyrics/ui/LyricsContextMenu";
import SongArtwork from "@/features/covers/ui/SongArtwork";
import { setLyricDotsPlaying } from "@/features/lyrics/engine/lyricDots";
import { PlainLyrics } from "@/features/lyrics/ui/PlainLyrics";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { VolumePicker } from "./VolumePicker";
import {
  useCallback,
  useEffect,
  createElement,
  useRef,
  useState,
  useMemo,
} from "react";
import { useNavigate } from "react-router-dom";
import { shouldReleaseTopPin, startsPinnedToTop } from "./lyricsTopPin";
import { usePlayerStore } from "../store/playerStore";
import {
  useKawarpEnabled,
  useLyricsEdgeBlur,
  useLyricsEdgeFade,
} from "../store/visualModeStore";
import { useScrollEdges } from "../hooks/useScrollEdges";
import { cn } from "@/shared/lib";
import { ISLAND_SURFACE } from "@/shared/ui";
import { playerEngine } from "../engine/playerEngine";
import {
  useLyricsStore,
  LyricsProviderIsland,
  braccatoThemeCss,
} from "@/features/lyrics";
import {
  AnimatePresence,
  motion,
  LayoutGroup,
  MotionConfig,
} from "framer-motion";
import { PlayerUiElements } from "./PlayerUiElements";
import { DownLine } from "@mingcute/react";
import { preloadCoverArt, useCoverSrc } from "@/features/covers";
import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import "@braccato/core/element";
import "@braccato/core/styles/variables.css";
import "@braccato/core/styles/lyrics.css";
import "@braccato/core/styles/instrumental.css";
import KawarpWrapper from "./KawarpWrapper";
import AmbientLayer from "./AmbientLayer";
import { BetaVisualsWarning } from "./BetaVisualsWarning";
import { useTranslation } from "@/languages";

const BRACCATO_TAG = "braccato-lyrics";
const KAWARP_FADE_IN_MS = 600;

interface BraccatoLyricsViewProps {
  lyrics: any[];
}

function BraccatoLyricsView({ lyrics: sourceLyrics }: BraccatoLyricsViewProps) {
  const syncMode = usePersonalization((s) => s.lyricsSync);
  const lyrics = useMemo(
    () =>
      syncMode === "lines"
        ? sourceLyrics.map((line) => ({ ...line, parts: undefined }))
        : sourceLyrics,
    [sourceLyrics, syncMode],
  );
  const status = usePlayerStore((s) => s.status);
  const lyricsSize = usePersonalization((s) => s.lyricsSize);
  const lyricsBlur = usePersonalization((s) => s.lyricsBlur);
  const textStyle = usePersonalization((s) => s.lyricsTextStyle);
  const animation = usePersonalization((s) => s.lyricsAnimation);
  const edgeFade = useLyricsEdgeFade();
  const edgeBlur = useLyricsEdgeBlur();
  const elementRef = useRef<any>(null);
  const latestLyricsRef = useRef(lyrics);
  const freeScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWheelTimeRef = useRef(0);
  const isInFreeSearchRef = useRef(false);
  const waitingForAudioAfterClickRef = useRef(false);
  const pinnedToTopRef = useRef(
    startsPinnedToTop(status, usePlayerStore.getState().positionMs),
  );

  const scrollToActiveLine = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const el = elementRef.current;
      if (!el) return false;

      const activeEls = (el as HTMLElement).querySelectorAll<HTMLElement>(
        ".blyrics--active",
      );
      if (activeEls.length === 0) return false;
      const activeEl = activeEls[activeEls.length - 1];

      const containerRect = el.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      if (containerRect.height === 0 || elRect.height === 0) return false;

      const offset = elRect.top - containerRect.top + el.scrollTop;
      const targetScrollTop =
        offset - containerRect.height / 2 + elRect.height / 2;

      if (behavior === "auto") {
        el.scrollTop = Math.max(0, targetScrollTop);
      } else {
        el.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior,
        });
      }
      return true;
    },
    [],
  );

  useEffect(() => {
    if (elementRef.current)
      elementRef.current.theme =
        braccatoThemeCss +
        buildLyricsAppearance(lyricsSize, textStyle, animation, lyricsBlur);
  }, [lyricsSize, lyricsBlur, textStyle, animation]);

  useEffect(() => {
    setLyricDotsPlaying(
      elementRef.current,
      status === "playing",
      usePlayerStore.getState().positionMs,
    );
  }, [status]);

  const returnToFollowingMode = useCallback(() => {
    if (freeScrollTimerRef.current) {
      clearTimeout(freeScrollTimerRef.current);
      freeScrollTimerRef.current = null;
    }
    isInFreeSearchRef.current = false;
    lastWheelTimeRef.current = 0;

    const el = elementRef.current;
    if (!el) return;

    if (el.renderer) {
      el.renderer.resumeAutoscroll?.();
      const engine = (el.renderer as any)?.engine;
      if (engine) {
        engine.scrollResumeTime = 0;
        engine.nextScrollAllowedTime = 0;
        engine.queuedScroll = true;
      }
    }

    scrollToActiveLine("smooth");
  }, [scrollToActiveLine]);

  const returnToFollowingModeRef = useRef(returnToFollowingMode);
  returnToFollowingModeRef.current = returnToFollowingMode;

  const handleUserInteraction = useCallback(() => {
    pinnedToTopRef.current = false;
    lastWheelTimeRef.current = Date.now();
    isInFreeSearchRef.current = true;

    const el = elementRef.current;
    if (el?.renderer) {
      el.renderer.noteUserScroll?.();
    }

    if (freeScrollTimerRef.current) {
      clearTimeout(freeScrollTimerRef.current);
      freeScrollTimerRef.current = null;
    }

    freeScrollTimerRef.current = setTimeout(() => {
      const elapsed = Date.now() - lastWheelTimeRef.current;
      if (elapsed < 5900) return;

      returnToFollowingMode();
    }, 6000);
  }, [returnToFollowingMode]);

  const handleUserInteractionRef = useRef(handleUserInteraction);
  handleUserInteractionRef.current = handleUserInteraction;

  const setElement = useCallback(
    (el: any) => {
      elementRef.current = el;
      if (!el) return;
      setLyricDotsPlaying(
        el,
        usePlayerStore.getState().status === "playing",
        usePlayerStore.getState().positionMs,
      );
      const prefs = usePersonalization.getState();
      el.theme =
        braccatoThemeCss +
        buildLyricsAppearance(
          prefs.lyricsSize,
          prefs.lyricsTextStyle,
          prefs.lyricsAnimation,
          prefs.lyricsBlur,
        );
      el.lyrics = latestLyricsRef.current;
      el.source = "#feel-audio";

      const handleBraccatoLineClick = (e: Event) => {
        const isAudioLoading = playerEngine.getSnapshot().status === "loading";
        if (isAudioLoading) {
          waitingForAudioAfterClickRef.current = true;
          isInFreeSearchRef.current = true;
          if (freeScrollTimerRef.current) {
            clearTimeout(freeScrollTimerRef.current);
            freeScrollTimerRef.current = null;
          }
          if (el.renderer) {
            el.renderer.noteUserScroll?.();
            el.renderer.noteUserScroll?.();
            el.renderer.noteUserScroll?.();
          }
        } else {
          returnToFollowingModeRef.current();
        }

        const detail = (e as CustomEvent).detail as
          { timeS?: number; time?: number } | undefined;
        const timeMs =
          detail?.timeS !== undefined
            ? Math.round(detail.timeS * 1000)
            : detail?.time !== undefined
              ? detail.time > 1000
                ? Math.round(detail.time)
                : Math.round(detail.time * 1000)
              : null;
        if (timeMs !== null) {
          playerEngine.seek(timeMs, true);
        }
      };

      const onUserScroll = () => {
        handleUserInteractionRef.current();
      };

      const onLyricsLoaded = () => {
        setLyricDotsPlaying(
          el,
          usePlayerStore.getState().status === "playing",
          usePlayerStore.getState().positionMs,
        );
        if (waitingForAudioAfterClickRef.current) return;
        requestAnimationFrame(() => {
          if (!waitingForAudioAfterClickRef.current) {
            scrollToActiveLine("auto");
          }
        });
      };

      let syncRafId: number;
      let lastReportedIndex = -1;

      const checkActiveLine = () => {
        // minimized or hidden: stop until the window shows again
        if (!isWindowVisible()) return;
        const audioEl = document.getElementById(
          "feel-audio",
        ) as HTMLAudioElement | null;
        if (audioEl && !Number.isNaN(audioEl.currentTime)) {
          const currentMs = audioEl.currentTime * 1000;
          const lines = useLyricsStore.getState().syncedLines;
          let idx = -1;
          for (let i = 0; i < lines.length; i++) {
            const prevEnd =
              i > 0 && lines[i - 1].words && lines[i - 1].words!.length > 0
                ? lines[i - 1].words![lines[i - 1].words!.length - 1].endMs
                : i > 0
                  ? lines[i - 1].timeMs
                  : 0;
            const targetEarlyMs = lines[i].timeMs;
            if (targetEarlyMs <= currentMs) {
              idx = i;
            } else {
              break;
            }
          }
          if (idx !== lastReportedIndex) {
            lastReportedIndex = idx;
            setLyricDotsPlaying(
              el,
              usePlayerStore.getState().status === "playing",
              currentMs,
            );
            useLyricsStore.getState().setActiveLineIndex(idx >= 0 ? idx : null);
          }
        }
        syncRafId = requestAnimationFrame(checkActiveLine);
      };

      syncRafId = requestAnimationFrame(checkActiveLine);
      const stopWatchingVisibility = onWindowVisibilityChange((visible) => {
        if (!visible) return;
        cancelAnimationFrame(syncRafId);
        syncRafId = requestAnimationFrame(checkActiveLine);
      });

      el.addEventListener("braccato:lyrics-loaded", onLyricsLoaded);
      el.addEventListener("braccato:line-click", handleBraccatoLineClick);
      el.addEventListener("wheel", onUserScroll, {
        passive: true,
        capture: true,
      });
      el.addEventListener("touchmove", onUserScroll, {
        passive: true,
        capture: true,
      });

      return () => {
        cancelAnimationFrame(syncRafId);
        stopWatchingVisibility();
        useLyricsStore.getState().setActiveLineIndex(null);
        el.removeEventListener("braccato:lyrics-loaded", onLyricsLoaded);
        el.removeEventListener("braccato:line-click", handleBraccatoLineClick);
        el.removeEventListener("wheel", onUserScroll, { capture: true });
        el.removeEventListener("touchmove", onUserScroll, { capture: true });
        if (freeScrollTimerRef.current) {
          clearTimeout(freeScrollTimerRef.current);
          freeScrollTimerRef.current = null;
        }
        elementRef.current = null;
      };
    },
    [scrollToActiveLine],
  );

  useEffect(() => {
    latestLyricsRef.current = lyrics;
    const element = elementRef.current;
    if (element) element.lyrics = lyrics;
  }, [lyrics]);

  useEffect(() => {
    if (
      (status === "playing" || status === "paused") &&
      waitingForAudioAfterClickRef.current
    ) {
      waitingForAudioAfterClickRef.current = false;
      returnToFollowingMode();
    }
  }, [status, returnToFollowingMode]);

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;

    const checkAndScroll = () => {
      if (
        cancelled ||
        waitingForAudioAfterClickRef.current ||
        pinnedToTopRef.current
      )
        return;
      attempts++;
      const success = scrollToActiveLine("auto");
      if (!success && attempts < 30) {
        requestAnimationFrame(checkAndScroll);
      }
    };

    const rafId = requestAnimationFrame(checkAndScroll);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [lyrics, scrollToActiveLine]);

  useEffect(() => {
    if (!pinnedToTopRef.current) return;
    const startedAt = performance.now();
    let rafId = 0;
    const holdTop = () => {
      const el = elementRef.current as HTMLElement & {
        renderer?: {
          noteUserScroll?: () => void;
          resumeAutoscroll?: () => void;
        };
      };
      if (!pinnedToTopRef.current) return;
      const audio = document.getElementById(
        "feel-audio",
      ) as HTMLAudioElement | null;
      const release = shouldReleaseTopPin({
        status: playerEngine.getSnapshot().status,
        audioPaused: !audio || audio.paused,
        audioTimeMs: (audio?.currentTime ?? 0) * 1000,
        pinnedForMs: performance.now() - startedAt,
      });
      if (release) {
        pinnedToTopRef.current = false;
        el?.renderer?.resumeAutoscroll?.();
        return;
      }
      if (el) {
        el.renderer?.noteUserScroll?.();
        if (el.scrollTop !== 0) el.scrollTop = 0;
      }
      rafId = requestAnimationFrame(holdTop);
    };
    rafId = requestAnimationFrame(holdTop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const { atTop, atBottom } = useScrollEdges(elementRef, lyrics);

  return (
    <div className="relative flex flex-col flex-1 w-full h-full min-h-0">
      {createElement(BRACCATO_TAG, {
        ref: setElement,
        source: "#feel-audio",
        className: cn(
          "block flex-1 w-full h-full px-6",
          edgeFade && "lyrics-edge-fog",
        ),
        "data-at-top": atTop ? "" : undefined,
        "data-at-bottom": atBottom ? "" : undefined,
        style: {
          overflowY: "auto",
          overflowX: "hidden",
          position: "relative",
          scrollbarWidth: "none",
        },
      })}
      {edgeBlur && (
        <>
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 h-[18%] backdrop-blur-xs transition-opacity duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] [mask-image:linear-gradient(to_bottom,black,transparent)]",
              atTop ? "opacity-0" : "opacity-100",
            )}
          />
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 h-[26%] backdrop-blur-xs transition-opacity duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] [mask-image:linear-gradient(to_top,black,transparent)]",
              atBottom ? "opacity-0" : "opacity-100",
            )}
          />
        </>
      )}
    </div>
  );
}

export interface FullscreenPlayerProps {
  effectsReady?: boolean;
  onClose: () => void;
}

export function FullscreenPlayer({
  effectsReady = true,
  onClose,
}: FullscreenPlayerProps) {
  const prefs = usePersonalization();
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [translationOpen, setTranslationOpen] = useState(false);
  const clip = useLyricsClip();
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.fullscreenIdle =
      idle && prefs.hideIdleControls && !contextMenu && !translationOpen
        ? "true"
        : "false";
    return () => {
      delete document.documentElement.dataset.fullscreenIdle;
    };
  }, [idle, prefs.hideIdleControls, contextMenu, translationOpen]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), prefs.idleSeconds * 1000);
    };
    const hide = () => {
      clearTimeout(timer);
      setIdle(true);
    };
    const visibility = () => (document.hidden ? hide() : wake());
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [prefs.idleSeconds]);
  const { t } = useTranslation();
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const nextCoverUrl = usePlayerStore(
    (s) => s.queue[s.currentIndex + 1]?.coverUrl,
  );
  const coverUrl =
    (prefs.songArtwork && prefs.songArtworkPreview) || currentTrack?.coverUrl;
  const kawarpSrc = useCoverSrc(coverUrl);

  useEffect(() => {
    if (!currentTrack) {
      onClose();
    }
  }, [currentTrack, onClose]);

  const {
    braccatoLyrics,
    lyricsLoading,
    lyricsError,
    plainLyrics,
    rawFormat,
    availableProviders,
    currentLyricsTrackId,
  } = useLyricsStore();

  const onError = useCallback((err: Error) => {
    console.error("kawarp load error:", err);
  }, []);

  const baseKawarpEnabled = useKawarpEnabled();
  const kawarpEnabled = baseKawarpEnabled && prefs.fullscreenMotion;
  const [kawarpShown, setKawarpShown] = useState(false);
  const [kawarpWasEnabled, setKawarpWasEnabled] = useState(kawarpEnabled);
  if (kawarpWasEnabled !== kawarpEnabled) {
    setKawarpWasEnabled(kawarpEnabled);
    setKawarpShown(false);
  }
  const onKawarpLoad = useCallback(() => {
    setTimeout(() => setKawarpShown(true), KAWARP_FADE_IN_MS);
  }, []);

  useEffect(() => {
    void preloadCoverArt(coverUrl);
    void preloadCoverArt(nextCoverUrl);
  }, [coverUrl, nextCoverUrl]);

  const currentTrackId = currentTrack?.id;
  const isMatchingTrack = Boolean(
    currentTrackId && currentLyricsTrackId === currentTrackId,
  );
  const isUnsynced =
    rawFormat === "plain" ||
    !braccatoLyrics.some((line) => line.startTimeMs > 0);
  const hasLyrics = isMatchingTrack && braccatoLyrics.length > 0 && !isUnsynced;
  const showProviderIsland = hasLyrics && availableProviders.length > 0;
  const isInstrumental =
    isMatchingTrack &&
    !lyricsLoading &&
    !hasLyrics &&
    !lyricsError &&
    plainLyrics === "[INSTRUMENTAL]";

  const hasAnyLyrics =
    isMatchingTrack && (hasLyrics || Boolean(plainLyrics && !isInstrumental));
  const view = !lyricsLoading && !hasAnyLyrics ? "artwork" : prefs.lyricsView;
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="feel-fullscreen">
        <div
          data-view={view}
          data-theme="dark"
          data-idle={
            idle && prefs.hideIdleControls && !contextMenu && !translationOpen
          }
          onContextMenu={(event) => {
            event.preventDefault();
            setContextMenu({ x: event.clientX, y: event.clientY });
          }}
          className="feel-fullscreen dark relative h-full w-full overflow-hidden bg-black text-white"
        >
          <div className="absolute inset-0 overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ backgroundColor: "var(--color-bg-primary)" }}
            />
            {(kawarpSrc || coverUrl) && (!kawarpShown || !kawarpEnabled) && (
              <img
                src={kawarpSrc || coverUrl}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover pointer-events-none"
                style={{
                  filter: "blur(64px) saturate(1.3)",
                  transform: "scale(1.3)",
                }}
              />
            )}
            {effectsReady && kawarpEnabled ? (
              <KawarpWrapper
                src={kawarpSrc}
                onLoad={onKawarpLoad}
                onError={onError}
              />
            ) : null}
            <AmbientLayer trackId={currentTrackId} />
            <CustomVisualizer hasCover={Boolean(coverUrl)} />
          </div>

          <style>{`.feel-fullscreen .fullscreen-controls { transition: opacity 120ms ease; } .feel-fullscreen[data-idle="true"] .fullscreen-controls { opacity:0; pointer-events:none; } .feel-fullscreen[data-idle="true"] { cursor:none; }`}</style>
          <div
            className="absolute inset-0 z-[1]"
            style={{ background: `rgba(0,0,0,${prefs.fullscreenDim / 100})` }}
          />

          <div className="absolute inset-0 z-10 flex feel-fullscreen-content">
            <AnimatePresence initial={false} mode="popLayout">
              {view !== "lyrics" && (
                <motion.div
                  key="artwork"
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  style={{ width: view === "split" ? "50%" : "100%" }}
                  className="feel-artwork-column absolute inset-y-0 left-0 flex flex-col items-center justify-center gap-5"
                >
                  <PlayerUiElements onClose={onClose} />
                </motion.div>
              )}
            </AnimatePresence>

            <motion.div
              initial={false}
              animate={{
                left: view === "lyrics" ? "0%" : "50%",
                width: view === "lyrics" ? "100%" : "50%",
                opacity: view === "artwork" ? 0 : 1,
                x: view === "artwork" ? 30 : 0,
                paddingTop: view === "lyrics" ? 140 : 0,
                paddingBottom: view === "lyrics" ? 65 : 0,
                paddingLeft:
                  view === "lyrics"
                    ? Math.max(32, window.innerWidth * 0.15)
                    : 8,
                paddingRight:
                  view === "lyrics"
                    ? Math.max(32, window.innerWidth * 0.15)
                    : 24,
              }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden={view === "artwork"}
              style={{ pointerEvents: view === "artwork" ? "none" : "auto" }}
              className="feel-lyrics-column absolute inset-y-0 h-full min-h-0 pl-2 pr-6 flex flex-col"
            >
              <div
                className="flex-1 min-h-0 relative w-full h-full"
                style={{
                  display: hasLyrics ? "flex" : "none",
                }}
              >
                <AnimatePresence initial={false}>
                  {hasLyrics && (
                    <motion.div
                      key={`lyrics-${currentTrackId}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, pointerEvents: "none" }}
                      transition={{ duration: 0.22, ease: "easeInOut" }}
                      className="absolute inset-0 flex flex-col"
                    >
                      <BraccatoLyricsView lyrics={braccatoLyrics} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <AnimatePresence mode="wait">
                {!hasLyrics && lyricsLoading ? (
                  <motion.div
                    key="skeleton"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 flex flex-col items-center justify-center"
                  >
                    <div className="flex flex-col gap-5 w-full max-w-[500px]">
                      {[80, 65, 45, 70, 55, 85, 60, 50, 75, 40, 65, 55].map(
                        (w, i) => (
                          <div
                            key={i}
                            className="h-5 rounded animate-pulse bg-border-alpha-14"
                            style={{ width: `${w}%` }}
                          />
                        ),
                      )}
                    </div>
                  </motion.div>
                ) : !hasLyrics && isInstrumental ? (
                  <motion.div
                    key="instrumental"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 flex items-center justify-center text-text-tertiary text-lg"
                  >
                    <span>{t("player.instrumental")}</span>
                  </motion.div>
                ) : !hasLyrics &&
                  plainLyrics &&
                  isMatchingTrack &&
                  !isInstrumental ? (
                  <PlainLyrics text={plainLyrics} fontSize={prefs.lyricsSize} />
                ) : !hasLyrics ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 flex items-center justify-center text-text-tertiary"
                  >
                    <div className="flex flex-col items-center justify-center gap-3 opacity-80">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="48"
                        height="48"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="opacity-40"
                      >
                        <path d="M9 18V5l12-2v13"></path>
                        <circle cx="6" cy="18" r="3"></circle>
                        <circle cx="18" cy="16" r="3"></circle>
                        <line x1="2" y1="2" x2="22" y2="22"></line>
                      </svg>
                      <span
                        className="text-[15px] font-[400] max-w-[250px] text-center"
                        style={{ lineHeight: "1.4" }}
                      >
                        {lyricsError || t("player.no_lyrics_found")}
                      </span>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          </div>

          <AnimatePresence initial={false}>
            {view === "lyrics" && (
              <motion.div
                key="compact-artwork"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="absolute top-16 left-1/2 -translate-x-1/2 z-20 text-center pointer-events-none"
              >
                <div className="flex items-center justify-center gap-2">
                  <motion.span
                    layoutId={`fullscreen-artwork-${currentTrackId}`}
                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className="relative block h-7 w-7 shrink-0 overflow-hidden rounded-md"
                  >
                    <SongArtwork
                      customScope="player"
                      src={currentTrack?.coverUrl || ""}
                      alt=""
                      fill
                      sizes="28px"
                    />
                  </motion.span>
                  <strong className="max-w-[65vw] truncate text-xl">
                    {currentTrack?.title}
                  </strong>
                </div>
                <p className="mt-1 text-sm text-white/50">
                  {currentTrack?.artists}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          {translationOpen && (
            <LyricsTranslation
              key={currentTrackId}
              text={
                plainLyrics ||
                useLyricsStore
                  .getState()
                  .syncedLines.map((l) => l.text)
                  .join("\n")
              }
              onClose={() => setTranslationOpen(false)}
            />
          )}
          {clip.recording && (
            <button
              type="button"
              onClick={() => void clip.toggle()}
              className="absolute top-16 right-6 z-[101] rounded-full px-4 py-2 text-sm bg-red-500/80 text-white border-0 cursor-pointer"
            >
              <UiText id="f097f5f48213" />
            </button>
          )}
          {clip.error && (
            <p
              role="status"
              className="absolute bottom-16 inset-x-8 text-center text-sm z-[101] text-white/80"
            >
              {clip.error}
            </p>
          )}
          {contextMenu && (
            <LyricsContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              onClose={() => setContextMenu(null)}
              onTranslate={() => {
                setTranslationOpen(true);
                setContextMenu(null);
              }}
              onClip={() => void clip.toggle()}
              recording={clip.recording}
            />
          )}
          <div className="fullscreen-controls absolute bottom-5 left-1/2 -translate-x-1/2 z-30 w-56">
            <VolumePicker
              showIcon={false}
              size="sm"
              fillColor="#ffffff"
              className="w-full"
            />
          </div>
          <button
            type="button"
            aria-label={t("player.close_fullscreen")}
            onClick={onClose}
            data-no-window-drag
            className={cn(
              "fullscreen-controls absolute top-[20px] left-1/2 -translate-x-1/2 z-30 inline-flex h-[32px] w-[32px] items-center justify-center border-none bg-transparent text-white/80 hover:text-white active:scale-[0.94] transition-all cursor-pointer select-none pointer-events-auto",
            )}
          >
            <DownLine size={18} />
          </button>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

export default function PlayerPage() {
  const navigate = useNavigate();
  return <FullscreenPlayer onClose={() => navigate(-1)} />;
}
