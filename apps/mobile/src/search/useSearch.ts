import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  collectionPath,
  collectionPreviewState,
} from "@/features/collection/lib/collectionPreview";
import { useModalStore } from "@/features/library";
import { playerEngine } from "@/features/player";
import { formatPlaybackTime } from "@/features/player/ui/TimelineSlider";
import { useSearchHistoryStore } from "@/features/search";
import {
  useSearchAlbums,
  useSearchAll,
  useSearchArtists,
  useSearchPlaylists,
  useSearchTracks,
} from "@/features/search/hooks";
import { useTranslation } from "@/languages";
import { mediaUrl, toClientTrack, toMaxQualityAvatarUrl } from "@/shared/api";

export const SEARCH_FILTERS = [
  "all",
  "tracks",
  "artists",
  "albums",
  "playlists",
] as const;
export type SearchFilter = (typeof SEARCH_FILTERS)[number];

const LIMITS = { limit: 20, debounceMs: 320 };

const coverOf = (item: any): string =>
  item.cover ? mediaUrl(item.cover.url) : (item.coverUrl ?? "");

const artistsOf = (item: any) => ({
  artists: Array.isArray(item.artists)
    ? item.artists.map((artist: any) => artist.name).join(", ")
    : (item.author ?? item.artists ?? ""),
  artistId: item.artists?.[0]?.id,
  artistList: Array.isArray(item.artists)
    ? item.artists.map(({ id, name }: any) => ({ id, name }))
    : undefined,
});

/** one row shape for every kind of result, the way SearchResultsList wants it */
export function toSearchRow(item: any, kind: string) {
  const coverUrl = coverOf(item);
  if (kind === "track") {
    const track = toClientTrack(item);
    return {
      ...track,
      ...item,
      _type: "track",
      coverUrl: track.coverUrl || coverUrl,
      artists: track.artists,
      artistId: track.artistId,
      artistList: track.artistList,
    };
  }
  if (kind === "artist")
    return {
      ...item,
      _type: "artist",
      title: item.name,
      coverUrl: toMaxQualityAvatarUrl(coverUrl),
      artists: "",
    };
  return { ...item, _type: kind, coverUrl, ...artistsOf(item) };
}

export function useSearch(open: boolean) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const addHistoryItem = useSearchHistoryStore((state) => state.addItem);
  const closeSearch = useModalStore((state) => state.closeSearch);
  const when = (kind: SearchFilter) => ({
    ...LIMITS,
    enabled: open && filter === kind,
  });

  const all = useSearchAll(query, when("all"));
  const tracks = useSearchTracks(query, when("tracks"));
  const artists = useSearchArtists(query, when("artists"));
  const albums = useSearchAlbums(query, when("albums"));
  const playlists = useSearchPlaylists(query, when("playlists"));
  const active = { all, tracks, artists, albums, playlists }[filter];

  const rows = useMemo(() => {
    if (filter === "all")
      return all.items.map((item: any) => toSearchRow(item, item.type));
    if (filter === "tracks")
      return tracks.tracks.map((item: any) => toSearchRow(item, "track"));
    if (filter === "artists")
      return artists.artists.map((item: any) => toSearchRow(item, "artist"));
    if (filter === "albums")
      return albums.albums.map((item: any) => toSearchRow(item, "album"));
    return playlists.playlists.map((item: any) =>
      toSearchRow(item, "playlist"),
    );
  }, [
    filter,
    all.items,
    tracks.tracks,
    artists.artists,
    albums.albums,
    playlists.playlists,
  ]);

  const submit = useCallback(
    (text: string) => {
      const title = text.trim();
      if (!title) return;
      addHistoryItem({
        id: `query:${title.toLowerCase()}`,
        type: "query",
        title,
      });
    },
    [addHistoryItem],
  );

  const play = useCallback(
    (track: any) => {
      if (!track) return;
      const durationMs = track.durationMs ?? track.duration_ms;
      addHistoryItem({
        id: track.id,
        type: "track",
        title: track.title,
        subtitle: track.artists,
        coverUrl: track.coverUrl,
        explicit: track.explicit,
        duration: durationMs ? formatPlaybackTime(durationMs) : "",
        durationMs,
        itemData: track,
      });
      void playerEngine.playTrack(
        track,
        [track],
        `${track.title} Radio`,
        track.coverUrl,
      );
    },
    [addHistoryItem],
  );

  const openItem = useCallback(
    (item: any) => {
      closeSearch();
      const title = item.name || item.title;
      const kind =
        item._type === "artist" || item.followers !== undefined
          ? "artist"
          : item._type === "playlist" || item.owner !== undefined
            ? "playlist"
            : "album";
      const subtitle =
        kind === "artist"
          ? t("common.artists")
          : kind === "playlist"
            ? item.author || item.owner
            : item.artists || item.artist;
      addHistoryItem({
        id: item.id,
        type: kind,
        title,
        subtitle: subtitle || t(`common.${kind}s`),
        coverUrl: item.coverUrl,
        itemData: item,
      });
      if (kind === "artist") {
        navigate(`/artist?id=${encodeURIComponent(item.id)}`);
        return;
      }
      navigate(collectionPath(kind, item.id), {
        state: collectionPreviewState({
          coverUrl: item.coverUrl,
          title,
          subtitle,
        }),
      });
    },
    [addHistoryItem, closeSearch, navigate, t],
  );

  return {
    query,
    setQuery,
    filter,
    setFilter,
    rows,
    loading: active.loading,
    isEmpty:
      query.trim().length >= 2 &&
      !active.loading &&
      active.hasLoaded &&
      rows.length === 0,
    partialWarning: all.partialWarning,
    runNow: active.runNow,
    submit,
    play,
    openItem,
  };
}
