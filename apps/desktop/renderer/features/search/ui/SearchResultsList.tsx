import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { memo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import SongCardWithMenu from "@/features/player/ui/SongCardWithMenu";
import { useTranslation } from "@/languages";

export interface SearchResultsListProps {
  items: any[];
  grouped?: boolean;
  isArtistSearchFilter: boolean;
  isPlaylistSearchFilter: boolean;
  onPlayFromSearch: (track: any) => void;
  onNavigateItem: (item: any) => void;
  onScroll?: () => void;
  maskStyle?: React.CSSProperties;
  partialWarning?: string | null;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}

export const SearchResultsList = memo(function SearchResultsList({
  items,
  grouped = false,
  isArtistSearchFilter,
  isPlaylistSearchFilter,
  onPlayFromSearch,
  onNavigateItem,
  onScroll,
  maskStyle,
  partialWarning,
  scrollRef,
}: SearchResultsListProps) {
  const uiLabel = useUiLabel();

  const { t } = useTranslation();
  const internalRef = useRef<HTMLDivElement>(null);
  const containerRef = scrollRef ?? internalRef;

  // accurate 64px card estimate with 6px gap prevents overlap and restores spacing
  const rowVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 64,
    getItemKey: (index) => items[index]?.id || index,
    gap: 6,
    overscan: 5,
  });

  if (grouped) {
    const tracks = items.filter((item) => item._type === "track");
    const top = tracks[0] ?? items[0];
    const sections = [
      { type: "artist", label: t("common.artists") },
      { type: "album", label: t("common.albums") },
      { type: "playlist", label: t("common.playlists") },
    ];
    return (
      <div
        ref={containerRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto px-6 pb-8"
        style={maskStyle}
      >
        {partialWarning && (
          <p role="status" className="text-sm text-text-secondary">
            {partialWarning}
          </p>
        )}
        {top && (
          <section className="mb-6">
            <h2 className="text-sm font-medium text-text-tertiary mb-3">
              <UiText id="9d486254ded8" />
            </h2>
            <button
              type="button"
              onClick={() =>
                top._type === "track"
                  ? onPlayFromSearch(top)
                  : onNavigateItem(top)
              }
              className="flex items-center gap-5 text-left bg-transparent border-none rounded-xl p-0 cursor-pointer text-text-primary hover:opacity-80"
            >
              <img
                src={top.coverUrl || top.imageUrl || ""}
                alt=""
                className="h-20 w-20 object-cover rounded-xl bg-bg-elevated"
              />
              <span>
                <span className="block text-[10px] uppercase tracking-[.18em] text-text-tertiary mb-1">
                  {top._type || uiLabel("track")}
                  <UiText id="c6782cd84ae1" />
                </span>
                <span className="block text-2xl font-semibold">
                  {top.title || top.name}
                </span>
                <span className="block text-sm text-text-secondary">
                  {typeof top.artists === "string"
                    ? top.artists
                    : top.artist || ""}
                </span>
              </span>
            </button>
          </section>
        )}
        {tracks.length > 0 && (
          <section className="mb-6">
            <h2 className="text-sm font-medium text-text-tertiary mb-2">
              {t("common.songs")}
            </h2>
            <div className="flex flex-col gap-1">
              {tracks.map((track) => {
                const ms = track.durationMs ?? track.duration_ms ?? 0;
                return (
                  <SongCardWithMenu
                    key={track.id}
                    id={track.id}
                    title={track.title || track.name || ""}
                    artists={track.artists || ""}
                    artistId={track.artistId}
                    artistList={track.artistList}
                    coverUrl={track.coverUrl || ""}
                    explicit={track.explicit}
                    duration={
                      ms
                        ? `${Math.floor(ms / 60000)}:${Math.floor(
                            (ms % 60000) / 1000,
                          )
                            .toString()
                            .padStart(2, "0")}`
                        : ""
                    }
                    durationMs={ms}
                    searchType="track"
                    onPlay={() => onPlayFromSearch(track)}
                    onNavigate={() => onNavigateItem(track)}
                  />
                );
              })}
            </div>
          </section>
        )}
        {sections.map(({ type, label }) => {
          const entries = items.filter((item) => item._type === type);
          return (
            entries.length > 0 && (
              <section key={type} className="mb-7">
                <h2 className="text-sm font-medium text-text-tertiary mb-3">
                  {label}
                </h2>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-5">
                  {entries.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateItem(item)}
                      className="min-w-0 flex flex-col gap-2 text-left bg-transparent border-none p-0 cursor-pointer text-text-primary hover:opacity-80"
                    >
                      <img
                        src={item.coverUrl || item.imageUrl || ""}
                        alt=""
                        className={`aspect-square w-full object-cover bg-bg-elevated ${type === "artist" ? "rounded-full" : "rounded-xl"}`}
                      />
                      <span className="w-full truncate text-sm font-medium">
                        {item.title || item.name}
                      </span>
                      <span className="w-full truncate text-xs text-text-secondary">
                        {type === "artist"
                          ? item.subscribers || item.monthlyListeners
                            ? `${item.subscribers || item.monthlyListeners} listeners`
                            : uiLabel("Artist")
                          : [
                              typeof item.artists === "string"
                                ? item.artists
                                : item.artist || item.author || type,
                              item.year,
                              item.trackCount
                                ? `${item.trackCount} tracks`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      className="h-full overflow-y-auto px-[14px] pt-[8px] pb-[14px]"
      style={maskStyle}
    >
      <div
        className="relative w-full"
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
        }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const it = items[virtualRow.index];
          if (!it) return null;

          const isArtist =
            isArtistSearchFilter ||
            it._type === "artist" ||
            it.followers !== undefined;
          const isAlbumOrPlaylist =
            isPlaylistSearchFilter ||
            it._type === "playlist" ||
            it._type === "album";

          const subtitle =
            isArtist && it.followers
              ? t("common.followers", { count: it.followers.toLocaleString() })
              : isAlbumOrPlaylist &&
                  (it.totalTracks !== undefined ||
                    it.total_tracks !== undefined)
                ? `${it.totalTracks ?? it.total_tracks} ${t("common.tracks")}`
                : it.artists || it.artist || it.owner || "";

          const durationMs = it.durationMs ?? it.duration_ms;
          const durationStr = durationMs
            ? `${Math.floor(durationMs / 60000)}:${Math.floor(
                (durationMs % 60000) / 1000,
              )
                .toString()
                .padStart(2, "0")}`
            : "";

          return (
            <div
              key={virtualRow.key}
              ref={rowVirtualizer.measureElement}
              data-index={virtualRow.index}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <SongCardWithMenu
                id={it.id}
                title={it.title || it.name || ""}
                artistId={it.artistId ?? it.artist_id}
                artistList={it.artistList}
                artists={subtitle}
                coverUrl={it.coverUrl || it.imageUrl || ""}
                explicit={it.explicit}
                imageShape={isArtist ? "circle" : "square"}
                duration={durationStr}
                durationMs={durationMs}
                searchType={it._type}
                totalTracks={it.totalTracks ?? it.total_tracks}
                onPlay={
                  it._type === "track"
                    ? () => onPlayFromSearch(it)
                    : () => onNavigateItem(it)
                }
                onNavigate={() => onNavigateItem(it)}
              />
            </div>
          );
        })}
      </div>
      {partialWarning ? (
        <div className="text-accent-tertiary text-[12px] px-[8px] py-[6px] mt-[6px]">
          {partialWarning}
        </div>
      ) : null}
    </div>
  );
});

export default SearchResultsList;
