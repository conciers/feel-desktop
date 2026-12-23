import { memo } from "react";
import { playerEngine } from "@/features/player";
import SongCardWithMenu from "@/features/player/ui/SongCardWithMenu";
import SectionHeading from "@/features/home/ui/SectionHeading";
import type { ListeningNowSectionProps } from "@/features/home/ui/ListeningNowSection";

export type { ListeningNowSectionProps };

const ROWS = 4;

function formatDuration(durationMs: number | undefined): string | undefined {
  if (!durationMs) return undefined;
  const seconds = Math.floor((durationMs % 60000) / 1000);
  return `${Math.floor(durationMs / 60000)}:${seconds.toString().padStart(2, "0")}`;
}

/** the desktop's two columns, here pages of songs to swipe through */
function ListeningNowSection({
  title,
  icon,
  tracks,
  headingMarginTop,
}: ListeningNowSectionProps) {
  const pages = Array.from(
    { length: Math.ceil(tracks.length / ROWS) },
    (_, page) => tracks.slice(page * ROWS, (page + 1) * ROWS),
  );
  return (
    <section className="flex flex-col">
      <SectionHeading title={title} icon={icon} marginTop={headingMarginTop} />
      <div className="mt-[12px] flex snap-x snap-mandatory gap-[10px] overflow-x-auto scroll-px-[16px] px-[16px] [scrollbar-width:none]">
        {pages.map((page) => (
          <div
            key={page[0]!.id}
            className="w-[calc(100vw-54px)] max-w-[420px] shrink-0 snap-start rounded-[20px] bg-text-primary/[0.045] p-[6px]"
          >
            {page.map((track) => (
              <SongCardWithMenu
                key={track.id}
                id={track.id}
                title={track.title}
                artists={track.artists}
                artistId={track.artistId}
                artistList={track.artistList}
                coverUrl={track.coverUrl}
                duration={formatDuration(track.durationMs)}
                durationMs={track.durationMs}
                explicit={track.explicit}
                onPlay={() =>
                  void playerEngine.playTrack(
                    track,
                    tracks,
                    title,
                    track.coverUrl,
                  )
                }
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default memo(ListeningNowSection);
