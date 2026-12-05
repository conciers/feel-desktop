import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { useEffect, useState } from "react";
import {
  api,
  toClientTrack,
  mediaUrl,
  type ApiArtist,
  type ApiAlbum,
  type ApiPlaylist,
} from "@/shared/api";
import type { Track } from "@/shared/types";
export function OverlaySearchPanel({
  onPlay,
  onClose,
}: {
  onPlay: (track: Track) => void;
  onClose: () => void;
}) {
  const uiLabel = useUiLabel();

  const [query, setQuery] = useState(""),
    [collections, setCollections] = useState<(ApiAlbum | ApiPlaylist)[]>([]),
    [artists, setArtists] = useState<ApiArtist[]>([]),
    [results, setResults] = useState<Track[]>([]),
    [message, setMessage] = useState("Search for a song or artist.");
  useEffect(() => {
    let live = true;
    if (query.trim().length < 2) {
      setResults([]);
      setArtists([]);
      setCollections([]);
      setMessage("Type at least two characters.");
      return;
    }
    setMessage("Searching…");
    const timer = setTimeout(() => {
      void api
        .search(query, "all")
        .then((response) => {
          if (!live) return;
          const tracks = response.items
            .filter((item) => item.type === "track")
            .slice(0, 30)
            .map((item) => toClientTrack(item as any));
          setArtists(
            response.items
              .filter((item): item is ApiArtist => item.type === "artist")
              .slice(0, 12),
          );
          setResults(tracks);
          setCollections(
            response.items.filter(
              (item): item is ApiAlbum | ApiPlaylist =>
                item.type === "album" || item.type === "playlist",
            ),
          );
          setMessage(response.items.length ? "" : "No results found.");
        })
        .catch(() => {
          if (live) {
            setResults([]);
            setArtists([]);
            setCollections([]);
            setMessage("Search is unavailable. Try again.");
          }
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);
  return (
    <section
      className={`rounded-3xl h-full p-5 text-white flex flex-col search-popup-enter ${SETTINGS_GLASS_SURFACE}`}
      style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
    >
      <div className="flex gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={uiLabel("Search songs, artists, albums and playlists")}
          aria-label={uiLabel("Search from overlay")}
          className="w-full min-w-0 bg-white/10 text-white border-0 rounded-lg px-4 py-4 text-lg outline-none"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") onClose();
          }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={uiLabel("Close overlay search")}
          className="border-0 bg-transparent text-white px-2 cursor-pointer"
        >
          ×
        </button>
      </div>
      <div className="mt-4 flex-1 min-h-0 overflow-y-auto">
        {collections.length > 0 && (
          <p className="text-[10px] uppercase tracking-widest text-white/40 px-2">
            <UiText id="595c4cbfcf37" />
          </p>
        )}
        {collections.map((item) => (
          <button
            type="button"
            key={`${item.type}:${item.id}`}
            className="flex gap-3 items-center w-full rounded-xl p-3 border-0 bg-transparent hover:bg-white/10 text-white text-left cursor-pointer"
            onClick={async () => {
              setMessage("Loading songs…");
              try {
                const detail =
                  item.type === "album"
                    ? await api.getAlbum(item.id)
                    : await api.getPlaylist(item.id);
                setResults(detail.tracks.map(toClientTrack));
                setCollections([]);
                setArtists([]);
                setMessage(
                  detail.tracks.length ? item.title : "No songs available.",
                );
              } catch {
                setMessage("Could not open this collection.");
              }
            }}
          >
            <img
              src={mediaUrl(item.cover?.url || "")}
              className="h-10 w-10 rounded-lg object-cover"
              alt=""
            />
            <span className="min-w-0">
              <strong className="block truncate text-sm">{item.title}</strong>
              <span className="text-xs text-white/50 capitalize">
                {item.type}
                {item.type === "album" && item.year ? ` · ${item.year}` : ""}
              </span>
            </span>
          </button>
        ))}
        {artists.length > 0 && (
          <p className="text-[10px] uppercase tracking-widest text-white/40 px-2">
            <UiText id="1528d87e634e" />
          </p>
        )}
        {artists.map((artist) => (
          <button
            type="button"
            key={artist.id}
            className="flex gap-3 items-center w-full rounded-lg p-2 border-0 bg-transparent hover:bg-white/10 text-white text-left cursor-pointer"
            onClick={async () => {
              setMessage("Loading artist tracks…");
              try {
                const detail = await api.getArtist(artist.id);
                setResults(detail.tracks.slice(0, 8).map(toClientTrack));
                setArtists([]);
                setMessage(
                  detail.tracks.length ? artist.name : "No tracks available.",
                );
              } catch {
                setMessage("Could not load artist tracks.");
              }
            }}
          >
            <img
              src={mediaUrl(artist.cover?.url || "")}
              alt=""
              className="h-9 w-9 rounded-full object-cover"
            />
            <span className="min-w-0">
              <strong className="block truncate text-xs">{artist.name}</strong>
              <span className="text-[10px] text-white/40">
                <UiText id="6130a380a246" />
              </span>
            </span>
          </button>
        ))}
        {results.length > 0 && (
          <p className="text-[10px] uppercase tracking-widest text-white/40 px-2">
            <UiText id="e1404b4267e4" />
          </p>
        )}
        {results.map((track) => (
          <button
            key={track.id}
            type="button"
            onClick={() => onPlay(track)}
            className="flex gap-3 items-center w-full rounded-lg p-2 border-0 bg-transparent hover:bg-white/10 text-white text-left cursor-pointer"
          >
            <img
              src={track.coverUrl}
              alt=""
              className="h-9 w-9 rounded-md object-cover"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">
                {track.title}
              </span>
              <span className="block truncate text-[11px] text-white/50">
                {track.artists}
              </span>
            </span>
            <span className="text-[10px] text-white/40">
              {Math.floor((track.durationMs || 0) / 60000)}:
              {String(
                Math.floor(((track.durationMs || 0) % 60000) / 1000),
              ).padStart(2, "0")}
            </span>
          </button>
        ))}
        {message && (
          <p role="status" className="text-xs text-white/50 px-2">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
