import { AnimatePresence, motion } from "framer-motion";
import { useLyricsStore } from "@/features/lyrics";
import { PlainLyrics } from "@/features/lyrics/ui/PlainLyrics";
import { BraccatoLyricsView } from "@/features/player/ui/BraccatoLyricsView";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { useTranslation } from "@/languages";
import { useRemoteClock } from "~/connect/usePlayer";

const SKELETON = [80, 65, 45, 70, 55, 85, 60, 50];

export function useLyricsState(trackId: string | undefined) {
  const {
    braccatoLyrics,
    lyricsLoading,
    lyricsError,
    plainLyrics,
    rawFormat,
    currentLyricsTrackId,
  } = useLyricsStore();
  const matches = Boolean(trackId) && currentLyricsTrackId === trackId;
  const synced =
    matches &&
    rawFormat !== "plain" &&
    braccatoLyrics.some((line) => line.startTimeMs > 0);
  const instrumental =
    matches && !lyricsLoading && !synced && plainLyrics === "[INSTRUMENTAL]";
  return {
    lines: braccatoLyrics,
    loading: lyricsLoading,
    error: lyricsError,
    synced,
    instrumental,
    plain: matches && !synced && !instrumental ? plainLyrics : null,
  };
}

export function LyricsPane({ trackId }: { trackId: string | undefined }) {
  const { t } = useTranslation();
  const fontSize = usePersonalization((state) => state.lyricsSize);
  const clock = useRemoteClock();
  const lyrics = useLyricsState(trackId);

  if (lyrics.synced)
    return (
      <motion.div
        key={`synced-${trackId}-${Boolean(clock)}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.24 }}
        className="feel-lyrics absolute inset-0 flex flex-col"
      >
        <BraccatoLyricsView lyrics={lyrics.lines} clock={clock} />
      </motion.div>
    );
  if (lyrics.plain)
    return <PlainLyrics text={lyrics.plain} fontSize={fontSize} />;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={lyrics.loading ? "loading" : "empty"}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="absolute inset-0 flex flex-col justify-center gap-[20px] px-[28px]"
      >
        {lyrics.loading ? (
          SKELETON.map((width, index) => (
            <span
              key={index}
              className="block h-[22px] animate-pulse rounded-[7px] bg-white/10"
              style={{ width: `${width}%`, animationDelay: `${index * 90}ms` }}
            />
          ))
        ) : (
          <span className="text-center text-[16px] leading-relaxed text-white/60">
            {lyrics.instrumental
              ? t("player.instrumental")
              : lyrics.error || t("player.no_lyrics_found")}
          </span>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
