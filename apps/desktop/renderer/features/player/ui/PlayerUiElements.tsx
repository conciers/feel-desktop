import SongArtwork from "@/features/covers/ui/SongArtwork";
import { useEffect, useState } from "react";
import { MusicNote } from "@solar-icons/react";
import { AnimatePresence, motion } from "framer-motion";
import { useCoverReady, CoverImage } from "@/features/covers";
import { cn } from "@/shared/lib";
import { usePlayerStore } from "../store/playerStore";
import { FullscreenTrackInfo } from "./FullscreenTrackInfo";
import { FullscreenTimeline } from "./FullscreenTimeline";
import { FullscreenTransportControls } from "./FullscreenTransportControls";
import {
  BASE_COLUMN_WIDTH,
  fullscreenColumnScale,
} from "../lib/fullscreenScale";
import { useWindowState } from "@/features/navigation/hooks/useWindowState";

function useFullscreenColumnScale(): number {
  const { isEdgeToEdge } = useWindowState();
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!isEdgeToEdge) {
      setScale(1);
      return;
    }
    const update = () =>
      setScale(fullscreenColumnScale(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [isEdgeToEdge]);

  return scale;
}

interface PlayerUiElementsProps {
  onDuration?: (duration: number) => void;
  onClose?: () => void;
}

export function PlayerUiElements({ onClose }: PlayerUiElementsProps) {
  const track = usePlayerStore((s) => s.currentTrack);
  const coverUrl = track?.coverUrl || "";
  const isCoverLoaded = useCoverReady(coverUrl);
  const scale = useFullscreenColumnScale();

  return (
    <motion.div
      layout
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "flex min-w-[240px] flex-col items-stretch",
        "w-[min(540px,35vw,calc(100vh-280px))]",
      )}
    >
      <div className="relative">
        <motion.div
          layoutId={`fullscreen-artwork-${track?.id}`}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          data-ambient-hole
          className={cn(
            "relative aspect-square w-full shrink-0 overflow-hidden rounded-xl bg-black/20",
            coverUrl && !isCoverLoaded && "animate-pulse",
          )}
        >
          <FullscreenTrackInfo actionOnly />
          <AnimatePresence initial={false}>
            <motion.div
              key={track?.id || coverUrl || "empty"}
              initial={{ opacity: 0, filter: "blur(8px)" }}
              animate={{ opacity: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, filter: "blur(8px)" }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="absolute inset-0"
            >
              {coverUrl ? (
                <SongArtwork
                  customScope="player"
                  key={coverUrl}
                  src={coverUrl}
                  alt={track?.title || ""}
                  fill
                  sizes={`${Math.round(BASE_COLUMN_WIDTH * scale)}px`}
                  priority
                  unoptimized
                  className="rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-white/5 text-white/40">
                  <MusicNote size={64} />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>

      <div className="mt-[24px]">
        <FullscreenTrackInfo onClose={onClose} />
      </div>

      <div className="mt-[22px]">
        <FullscreenTimeline />
      </div>

      <div className="fullscreen-controls mt-[20px]">
        <FullscreenTransportControls />
      </div>
    </motion.div>
  );
}

export default PlayerUiElements;
