import { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLyricsStore } from "@/features/lyrics";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { EASE } from "~/ui/Sheet";

/** the line being sung, right under the cover */
export function LiveLine({ onOpen }: { onOpen: () => void }) {
  const { positionMs, currentTrack } = usePlayerState();
  const lines = useLyricsStore((state) => state.syncedLines);
  const lyricsTrackId = useLyricsStore((state) => state.currentLyricsTrackId);
  const synced = useMemo(() => lines.some((line) => line.timeMs > 0), [lines]);

  if (!synced || lyricsTrackId !== currentTrack?.id) return null;
  let current = -1;
  for (let i = 0; i < lines.length && lines[i]!.timeMs <= positionMs + 150; i++)
    current = i;
  const text = lines[current]?.text.trim() || "♪";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative block h-[44px] w-full overflow-hidden border-0 bg-transparent p-0 text-center"
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={current}
          initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
          transition={{ duration: 0.34, ease: EASE }}
          className="absolute inset-0 line-clamp-2 grid place-items-center px-[10px] font-montserrat text-[16px] font-[600] leading-[21px] text-white/85"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
