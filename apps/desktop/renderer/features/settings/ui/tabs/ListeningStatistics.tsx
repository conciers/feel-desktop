import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useListeningStats } from "../../store/listeningStatsStore";
import { api, mediaUrl } from "@/shared/api";
import CoverImage from "@/features/covers/ui/CoverImage";
export function ListeningStatistics() {
  const uiLabel = useUiLabel();

  const id = useAuthStore((s) => s.user?.id) || "";
  const account = useListeningStats((s) => s.accounts[id]);
  const tracks = useMemo(
    () =>
      Object.entries(account || {}).sort(
        (a, b) => b[1].listens - a[1].listens || b[1].seconds - a[1].seconds,
      ),
    [account],
  );
  const artists = useMemo(() => {
    const all = new Map<
      string,
      {
        name: string;
        seconds: number;
        listens: number;
        id?: string;
        coverUrl?: string;
      }
    >();
    for (const [, track] of tracks) {
      const entry = all.get(track.artist) || {
        name: track.artist,
        seconds: 0,
        listens: 0,
        id: track.artistId,
        coverUrl: track.coverUrl,
      };
      entry.seconds += track.seconds;
      entry.listens += track.listens;
      all.set(track.artist, entry);
    }
    return [...all.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 8);
  }, [tracks]);
  const [images, setImages] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void Promise.all(
      artists.map(async (artist) => {
        try {
          const id =
            artist.id ||
            (await api.search(artist.name, "artist")).items.find(
              (x) =>
                x.type === "artist" &&
                x.name.toLowerCase() === artist.name.toLowerCase(),
            )?.id;
          if (!id) return;
          const image = await api.getArtistImage(id);
          if (image && live)
            setImages((old) => ({ ...old, [artist.name]: mediaUrl(image) }));
        } catch {}
      }),
    );
    return () => {
      live = false;
    };
  }, [artists]);
  const seconds = tracks.reduce((sum, [, track]) => sum + track.seconds, 0),
    listens = tracks.reduce((sum, [, track]) => sum + track.listens, 0);
  return (
    <div className="space-y-9">
      <div className="grid grid-cols-3 rounded-2xl bg-white/[.045] p-6 gap-5">
        {[
          [listens, "Listenings"],
          [tracks.length, "Tracks"],
          [(seconds / 3600).toFixed(1), "Hours"],
        ].map(([value, label]) => (
          <div key={label}>
            <strong className="block text-3xl font-semibold tracking-tight tabular-nums">
              {value}
            </strong>
            <span className="block text-xs text-text-secondary mt-1">
              {label}
            </span>
          </div>
        ))}
      </div>
      <section>
        <h3 className="text-2xl font-semibold tracking-tight mb-5">
          <UiText id="4920f8b973fb" />
        </h3>
        <div className="flex gap-5 overflow-x-auto pb-3">
          {artists.map((artist) => (
            <div key={artist.name} className="text-center w-24 shrink-0">
              <div className="h-24 w-24 rounded-full overflow-hidden bg-white/5 mx-auto flex items-center justify-center">
                {images[artist.name] || artist.coverUrl ? (
                  <CoverImage
                    src={images[artist.name] || artist.coverUrl || ""}
                    alt={artist.name}
                    width={96}
                    height={96}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-3xl text-text-secondary">
                    {artist.name[0]}
                  </span>
                )}
              </div>
              <strong className="block text-xs truncate mt-3">
                {artist.name}
              </strong>
              <span className="block text-[11px] text-text-secondary mt-1">
                {artist.seconds >= 3600
                  ? `${(artist.seconds / 3600).toFixed(1)} hours`
                  : `${Math.round(artist.seconds / 60)} min`}
              </span>
              <span className="block text-[11px] text-text-tertiary">
                {artist.listens}
                <UiText id="0effba4bd994" />
              </span>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3 className="text-2xl font-semibold tracking-tight mb-4">
          <UiText id="02d5b4ae0a4d" />
        </h3>
        <div className="space-y-1">
          {tracks.slice(0, 20).map(([id, track], i) => (
            <div
              key={id}
              className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[.035]"
            >
              <span className="w-4 text-xs tabular-nums text-text-tertiary">
                {i + 1}
              </span>
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded bg-white/5">
                {track.coverUrl && (
                  <CoverImage
                    src={track.coverUrl}
                    width={32}
                    height={32}
                    alt=""
                  />
                )}
              </div>
              <span className="min-w-0 flex-1 text-xs truncate">
                <span className="text-text-secondary">{track.artist} — </span>
                {track.title}
              </span>
              <span className="text-xs tabular-nums text-text-secondary">
                {track.listens}
              </span>
            </div>
          ))}
        </div>
      </section>
      <p className="text-xs leading-relaxed text-text-tertiary">
        <UiText id="b21f39e79861" />{" "}
        {tracks.length === 0
          ? uiLabel("Play some music to start your statistics.")
          : ""}
      </p>
    </div>
  );
}
