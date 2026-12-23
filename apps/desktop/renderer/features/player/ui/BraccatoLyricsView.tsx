import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import "@braccato/core/element";
import "@braccato/core/styles/variables.css";
import "@braccato/core/styles/lyrics.css";
import "@braccato/core/styles/instrumental.css";
import { braccatoThemeCss, useLyricsStore } from "@/features/lyrics";
import { setLyricDotsPlaying } from "@/features/lyrics/engine/lyricDots";
import { buildLyricsAppearance } from "@/features/lyrics/engine/lyricsAppearance";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { cn } from "@/shared/lib";
import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import { playerEngine, type PlayerStatus } from "../engine/playerEngine";
import { useScrollEdges } from "../hooks/useScrollEdges";
import { usePlayerStore } from "../store/playerStore";
import { useLyricsEdgeBlur, useLyricsEdgeFade } from "../store/visualModeStore";
import { shouldReleaseTopPin, startsPinnedToTop } from "./lyricsTopPin";

const BRACCATO_TAG = "braccato-lyrics";

/** where the song is, when it does not play through this device's audio element */
export interface LyricsClock {
  status: PlayerStatus;
  positionMs: () => number;
}

function songClock(clock: LyricsClock | undefined) {
  if (clock)
    return { status: clock.status, positionMs: clock.positionMs() };
  const { status, positionMs } = usePlayerStore.getState();
  return { status, positionMs };
}

interface BraccatoLyricsViewProps {
  lyrics: any[];
  /** defaults to the audio element of this device */
  clock?: LyricsClock;
}

const audioElement = () =>
  document.getElementById("feel-audio") as HTMLAudioElement | null;

export function BraccatoLyricsView({
  lyrics: sourceLyrics,
  clock,
}: BraccatoLyricsViewProps) {
  const syncMode = usePersonalization((s) => s.lyricsSync);
  const lyrics = useMemo(
    () =>
      syncMode === "lines"
        ? sourceLyrics.map((line) => ({ ...line, parts: undefined }))
        : sourceLyrics,
    [sourceLyrics, syncMode],
  );
  const localStatus = usePlayerStore((s) => s.status);
  const status = clock?.status ?? localStatus;
  const clockRef = useRef(clock);
  clockRef.current = clock;
  const isRemote = clock !== undefined;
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
    !clock && startsPinnedToTop(status, usePlayerStore.getState().positionMs),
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
      songClock(clockRef.current).positionMs,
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
      const now = songClock(clockRef.current);
      setLyricDotsPlaying(el, now.status === "playing", now.positionMs);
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
      el.source = isRemote ? null : "#feel-audio";

      const handleBraccatoLineClick = (e: Event) => {
        const isAudioLoading =
          songClock(clockRef.current).status === "loading";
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
        const now = songClock(clockRef.current);
        setLyricDotsPlaying(el, now.status === "playing", now.positionMs);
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
        const remote = clockRef.current;
        const audioEl = remote ? null : audioElement();
        const currentMs = remote
          ? remote.positionMs()
          : (audioEl?.currentTime ?? NaN) * 1000;
        if (remote) {
          el.playing = remote.status === "playing";
          el.currentTime = currentMs / 1000;
        }
        if (!Number.isNaN(currentMs)) {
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
              songClock(remote).status === "playing",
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
    [scrollToActiveLine, isRemote],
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
      const audio = audioElement();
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
        source: isRemote ? null : "#feel-audio",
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
