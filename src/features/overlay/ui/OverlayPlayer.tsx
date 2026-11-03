import { useUiLabel } from "@/languages/UiText";
import { FavoriteStar } from "@/features/player/ui/FavoriteStar";
import { useEffect, useRef, useState } from "react";
import { OverlayLyricsView } from "./OverlayLyricsView";
import KawarpWrapper from "@/features/player/ui/KawarpWrapper";
import { Search3Line, StarFill, StarLine } from "@mingcute/react";
import {
  PlayerMorphIcon,
  ICON_PLAY,
  ICON_PAUSE,
} from "@/features/player/ui/morphPlayerIcons";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { SkipNext, SkipPrevious } from "@solar-icons/react";
import SongArtwork from "@/features/covers/ui/SongArtwork";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { FlatRange } from "@/shared/ui/FlatRange";
import type { OverlayStatePayload, OverlayAction } from "../contracts";
import { OverlaySearchPanel } from "./OverlaySearchPanel";
const drag = { WebkitAppRegion: "drag" } as React.CSSProperties,
  noDrag = { WebkitAppRegion: "no-drag" } as React.CSSProperties;
const send = (action: OverlayAction) =>
  window.feelElectron?.sendOverlayAction?.(action);
const format = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
export function OverlayPlayer() {
  const uiLabel = useUiLabel();

  const part =
    new URLSearchParams(location.hash.split("?")[1] || "").get("part") ||
    "player";
  const resizeCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => resizeCleanup.current?.(), []);
  const prefs = usePersonalization();
  const [state, setState] = useState<OverlayStatePayload>({
    status: "idle",
    track: null,
    positionMs: 0,
    durationMs: 0,
    volume: 1,
    isLiked: false,
  });
  const [visible, setVisible] = useState(
    () => !window.feelElectron?.onOverlayVisibility,
  );
  const [position, setPosition] = useState(0);
  useEffect(() => {
    document.documentElement.dataset.glass = prefs.glassEnabled ? "on" : "off";
  }, [prefs.glassEnabled]);
  useEffect(() => {
    if (part === "player") {
      send({ type: "resizeOverlay", payload: { height: 150, width: 360 } });
      send({
        type: "setDetachedLyrics",
        payload: { enabled: prefs.overlayLyrics },
      });
    }
  }, [part, prefs.overlayLyrics]);
  useEffect(() => {
    let live = true;
    window.feelElectron?.getOverlayInitialState?.().then((s) => {
      if (live && s) setState(s);
    });
    const dispose = window.feelElectron?.onOverlayState?.(setState);
    const visibility = window.feelElectron?.onOverlayVisibility?.((shown) => {
      setVisible(shown);
      if (shown)
        window.feelElectron?.getOverlayInitialState?.().then((s) => {
          if (live && s) setState(s);
        });
    });
    const timer = setTimeout(() => window.feelElectron?.overlayReady?.(), 0);
    return () => {
      live = false;
      dispose?.();
      visibility?.();
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    const sample = () => {
      const value =
        state.positionMs +
        (state.status === "playing" && state.positionAt
          ? Math.max(0, Date.now() - state.positionAt) *
            (state.playbackRate || 1)
          : 0);
      setPosition(
        Math.max(
          0,
          Math.min(
            state.durationMs || state.track?.durationMs || Infinity,
            value,
          ),
        ),
      );
    };
    sample();
    if (!visible || state.status !== "playing") return;
    let frame: number;
    const step = () => {
      sample();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [state, visible]);
  const duration = Math.max(
      1,
      state.durationMs || state.track?.durationMs || 1,
    ),
    playing = state.status === "playing";
  if (part === "search")
    return (
      <div className="h-screen w-screen bg-transparent p-2" style={noDrag}>
        <OverlaySearchPanel
          onClose={() => send({ type: "closeSearch" })}
          onPlay={(track) => send({ type: "playTrack", payload: { track } })}
        />
      </div>
    );
  if (part === "lyrics")
    return (
      <div className="h-screen w-screen p-2 bg-transparent" style={drag}>
        <div
          className="feel-glass h-full w-full rounded-[26px] overflow-hidden relative flex flex-col px-6 py-5 text-white border border-white/10"
          style={{ background: `rgba(24,24,30,${prefs.overlayOpacity / 120})` }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            <img
              src={state.track?.coverUrl || state.track?.cover || ""}
              alt=""
              className="absolute inset-0 h-full w-full object-cover scale-150 blur-[64px] opacity-60"
            />
            {visible && (
              <KawarpWrapper
                src={state.track?.coverUrl || state.track?.cover || undefined}
              />
            )}
            <div className="absolute inset-0 bg-black/45" />
          </div>
          <header className="relative mb-5 text-[11px] leading-relaxed text-white/65 min-w-0">
            <div className="truncate font-medium text-white/85">
              {state.track?.title || "Feel lyrics"}
            </div>
            <div className="truncate">{state.track?.artist}</div>
          </header>
          <OverlayLyricsView
            lines={state.lyrics}
            plainLyrics={state.plainLyrics}
            positionMs={position}
            playing={playing && visible}
            playbackRate={state.playbackRate}
          />
          <button
            type="button"
            aria-label={uiLabel("Resize lyrics overlay")}
            title={uiLabel("Drag to resize")}
            className="absolute right-2 bottom-2 w-6 h-6 border-0 bg-transparent text-white/30 cursor-se-resize rounded-lg"
            style={noDrag}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              resizeCleanup.current?.();
              const startX = event.screenX,
                startY = event.screenY,
                width = window.innerWidth,
                height = window.innerHeight;
              let frame = 0,
                nextWidth = width,
                nextHeight = height;
              const flush = () => {
                frame = 0;
                send({
                  type: "resizeLyrics",
                  payload: { width: nextWidth, height: nextHeight },
                });
              };
              const move = (e: PointerEvent) => {
                nextWidth = width + e.screenX - startX;
                nextHeight = height + e.screenY - startY;
                if (!frame) frame = requestAnimationFrame(flush);
              };
              const cleanup = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", cleanup);
                window.removeEventListener("pointercancel", cleanup);
                if (frame) {
                  cancelAnimationFrame(frame);
                  flush();
                }
                resizeCleanup.current = null;
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", cleanup);
              window.addEventListener("pointercancel", cleanup);
              resizeCleanup.current = cleanup;
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M5 12L12 5M9 12L12 9"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
    );
  return (
    <div
      className="h-screen w-screen p-1 bg-transparent select-none"
      style={drag}
    >
      <div
        className={`feel-overlay-player relative rounded-3xl overflow-hidden text-white p-3 ${SETTINGS_GLASS_SURFACE}`}
        style={{ borderRadius: Math.max(22, prefs.overlayRadius + 6) }}
      >
        <div
          className="pointer-events-none absolute left-0 bottom-0 top-0 bg-white/[.035]"
          style={{ width: `${Math.min(100, (position / duration) * 100)}%` }}
        />
        <div className="relative flex items-center gap-3">
          <div
            className="h-11 w-11 shrink-0 overflow-hidden rounded-xl"
            style={{ display: prefs.overlayArtwork ? undefined : "none" }}
          >
            <SongArtwork
              customScope="player"
              src={state.track?.coverUrl || state.track?.cover || ""}
              width={44}
              height={44}
              alt=""
              className="h-11 w-11 object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <strong className="block text-xs font-medium truncate">
              {state.track?.title || uiLabel("No track playing")}
            </strong>
            {prefs.overlayArtist && (
              <span className="block text-[10px] text-white/45 truncate mt-1">
                {state.track?.artist}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label={uiLabel("Search songs and artists in overlay")}
            title={uiLabel("Search")}
            style={noDrag}
            className="rounded-full p-2 bg-white/5 text-white/60"
            onClick={() => send({ type: "toggleSearch" })}
          >
            <Search3Line size={16} />
          </button>
        </div>
        <div
          className="relative mt-2 flex items-center justify-center gap-5"
          style={noDrag}
        >
          {prefs.overlayLikes && (
            <button
              type="button"
              data-feel-heart
              aria-label={state.isLiked ? "Unlike" : "Like"}
              aria-pressed={state.isLiked}
              onClick={() => send({ type: "like" })}
              className="bg-transparent text-white/65 p-1"
            >
              <FavoriteStar liked={!!state.isLiked} size={17} />
            </button>
          )}
          {prefs.overlayPrevious && (
            <button
              type="button"
              aria-label={uiLabel("Previous")}
              onClick={() => send({ type: "prev" })}
              className="bg-transparent text-white/65 p-1"
            >
              <SkipPrevious size={18} weight="Bold" />
            </button>
          )}
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => send({ type: "togglePlay" })}
            className="h-9 w-9 grid place-items-center rounded-full bg-white text-black border-0 shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            {playing ? "Ⅱ" : "▶"}
          </button>
          <button
            type="button"
            aria-label={uiLabel("Next")}
            onClick={() => send({ type: "next" })}
            className="bg-transparent text-white/65 p-1"
          >
            <SkipNext size={18} weight="Bold" />
          </button>
          <button
            type="button"
            aria-label={uiLabel("Open Feel")}
            onClick={() => send({ type: "focusMainWindow" })}
            className="bg-transparent text-white/40 p-1 text-sm"
          >
            ↗
          </button>
        </div>
        {prefs.overlayProgress && (
          <label
            className="relative flex items-center gap-2 text-[9px] text-white/40 mt-1 tabular-nums"
            style={noDrag}
          >
            <span>{format(position)}</span>
            <FlatRange
              aria-label={uiLabel("Overlay song position")}
              min={0}
              max={duration}
              step={1000}
              value={position}
              onChange={(event) =>
                send({
                  type: "seek",
                  payload: { positionMs: Number(event.target.value) },
                })
              }
            />
            <span>{format(duration)}</span>
          </label>
        )}
      </div>
    </div>
  );
}
export default OverlayPlayer;
