import { UiText } from "@/languages/UiText";
import { useMemo } from "react";
import { useStableNavigate } from "@/shared/hooks/useStableNavigate";
import CoverImage from "@/features/covers/ui/CoverImage";
import { playerEngine } from "@/features/player";
import type { PopularItem } from "../hooks/usePopularTracks";
export function HomeCharts({
  tracks,
  albums,
  saved,
}: {
  tracks: PopularItem[];
  albums: PopularItem[];
  saved: PopularItem[];
}) {
  const navigate = useStableNavigate();
  const artists = useMemo(() => {
    const all = new Map<
      string,
      { id: string; title: string; cover: string; count: number }
    >();
    for (const item of tracks) {
      if (item.type !== "track") continue;
      for (const artist of item.item.artistList || []) {
        if (!artist.id) continue;
        const old = all.get(artist.id) || {
          id: artist.id,
          title: artist.name,
          cover: item.item.coverUrl,
          count: 0,
        };
        old.count += item.playCount;
        all.set(artist.id, old);
      }
    }
    return [...all.values()].sort((a, b) => b.count - a.count).slice(0, 10);
  }, [tracks]);
  const columns = [
    {
      title: "Tracks",
      items: tracks
        .filter((i) => i.type === "track")
        .slice(0, 10)
        .map((i) => ({
          id: i.item.id,
          title: i.item.title,
          subtitle: i.type === "track" ? i.item.artists : "",
          cover: i.item.coverUrl,
          onClick: () => {
            if (i.type === "track") void playerEngine.playTrack(i.item);
          },
        })),
    },
    {
      title: "Playlists",
      items: saved
        .filter((i) => i.type === "playlist")
        .slice(0, 10)
        .map((i) => ({
          id: i.item.id,
          title: i.item.title,
          subtitle: i.type === "playlist" ? i.item.owner : "",
          cover: i.item.coverUrl,
          onClick: () =>
            navigate(
              `/collection?type=playlist&id=${encodeURIComponent(i.item.id)}`,
            ),
        })),
    },
    {
      title: "Artists",
      items: artists.map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: `${a.count.toLocaleString()} plays`,
        cover: a.cover,
        onClick: () => navigate(`/artist?id=${encodeURIComponent(a.id)}`),
      })),
    },
    {
      title: "Albums",
      items: albums.slice(0, 10).map((i) => ({
        id: i.item.id,
        title: i.item.title,
        subtitle: i.type === "album" ? i.item.artist : "",
        cover: i.item.coverUrl,
        onClick: () =>
          navigate(
            `/collection?type=album&id=${encodeURIComponent(i.item.id)}`,
          ),
      })),
    },
  ];
  if (!columns.some((c) => c.items.length)) return null;
  return (
    <section className="px-5 pt-9 pb-6">
      <h2 className="text-3xl font-semibold tracking-tight mb-4">
        <UiText id="8610e3e26dd7" />
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-7">
        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="text-sm text-text-tertiary mb-3">{column.title}</h3>
            {column.items.map((item, index) => (
              <button
                key={item.id}
                onClick={item.onClick}
                className="w-full flex items-center gap-3 text-left rounded-xl hover:bg-white/5 p-1.5 mb-1"
              >
                <span className="w-4 text-xs text-text-tertiary tabular-nums">
                  {index + 1}
                </span>
                <div className="w-11 h-11 shrink-0 rounded-lg overflow-hidden bg-white/5">
                  {item.cover && (
                    <CoverImage
                      src={item.cover}
                      width={44}
                      height={44}
                      alt=""
                    />
                  )}
                </div>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {item.title}
                  </span>
                  <span className="block truncate text-xs text-text-tertiary">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            ))}
            {!column.items.length && (
              <p className="text-xs text-text-tertiary">
                <UiText id="858ee4c186c3" />
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
