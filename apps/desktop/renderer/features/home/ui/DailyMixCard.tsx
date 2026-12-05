import { memo, useState } from "react";
import { ScrollableText } from "@/shared/ui";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import type { DailyMix } from "../hooks/useDailyMixes";
import { useDailyMixActions } from "../hooks/useDailyMixActions";
import DailyMixCover from "./DailyMixCover";
import CoverImage from "@/features/covers/ui/CoverImage";

export interface DailyMixCardProps {
  mix: DailyMix;
  index?: number;
  stacked?: boolean;
}

function DailyMixCard({ mix, index, stacked = false }: DailyMixCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const {
    menuItems,
    menuOpen,
    setMenuOpen,
    menuPosition,
    setMenuPosition,
    handleContextMenu,
    handleClick,
  } = useDailyMixActions(mix);

  const subtitleText =
    (mix.clusterArtists && mix.clusterArtists.length > 0
      ? mix.clusterArtists.join(", ")
      : mix.description) || "";

  const mixNumber = mix.title.match(/\d+/)?.[0] ?? String((index ?? 0) + 1);

  return (
    <div
      className={`group flex-shrink-0 ${stacked ? "w-[310px]" : "w-[175px]"} cursor-pointer select-none`}
      role="button"
      tabIndex={0}
      aria-label={`Open ${mix.title}`}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.currentTarget.click();
        }
      }}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onMouseEnter={() => setIsCardHovered(true)}
      onMouseLeave={() => setIsCardHovered(false)}
    >
      {stacked ? (
        <div className="relative h-[175px] w-full" aria-hidden="true">
          {Array.from(
            new Set(mix.tracks.map((track) => track.coverUrl).filter(Boolean)),
          )
            .slice(0, 4)
            .map((cover, i) => (
              <div
                key={cover}
                className="absolute top-0 h-[175px] w-[175px] overflow-hidden rounded-xl bg-border-alpha-14 shadow-lg transition-transform duration-200 group-hover:-translate-y-1"
                style={{
                  left: i * 43,
                  zIndex: 4 - i,
                  transform: `scale(${1 - i * 0.065})`,
                  transformOrigin: "left center",
                }}
              >
                <CoverImage
                  src={cover!}
                  alt=""
                  fill
                  sizes="175px"
                  className="object-cover"
                />
              </div>
            ))}
          {!mix.tracks.some((track) => track.coverUrl) && (
            <div className="h-[175px] w-[175px] rounded-xl bg-border-alpha-14" />
          )}
        </div>
      ) : (
        <DailyMixCover
          coverUrl={mix.coverUrl}
          mixNumber={mixNumber}
          imageLoaded={imageLoaded}
          onLoad={() => setImageLoaded(true)}
        />
      )}

      <div className="flex flex-col mt-[8px]">
        <span className="truncate text-[14px] font-[500] text-text-primary">
          {stacked
            ? mix.tracks
                .slice(0, 5)
                .map((track) => track.title)
                .join(", ") || mix.title
            : mix.title}
        </span>
        <ScrollableText
          text={
            stacked
              ? `${mix.tracks.length || mix.trackCount} tracks`
              : subtitleText
          }
          isParentHovered={isCardHovered}
          className="text-[13px] text-text-tertiary"
          fadeColorClass="from-bg-primary"
        />
      </div>

      {menuItems.length > 0 && (
        <DropdownMenu
          trigger={<span />}
          items={menuItems}
          open={menuOpen}
          onOpenChange={(isOpen) => {
            setMenuOpen(isOpen);
            if (!isOpen) setMenuPosition(null);
          }}
          position={menuPosition}
        />
      )}
    </div>
  );
}

export default memo(DailyMixCard);
