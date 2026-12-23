import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/features/auth";
import { offlineDb, type OfflinePlaylist } from "@/shared/storage/offlineDb";
import { useDownloads } from "./downloadManager";
import { Download2Line } from "@mingcute/react";
export function OfflineLibraryShelf() {
  const uiLabel = useUiLabel();

  const owner = useAuthStore((s) => s.user?.id);
  const revision = useDownloads((s) => s.revision);
  const [playlists, setPlaylists] = useState<OfflinePlaylist[]>([]);
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    const load = () => {
      if (!owner) {
        setPlaylists([]);
        return;
      }
      void offlineDb
        .listPlaylists(owner)
        .then((p) => {
          if (active) setPlaylists(p);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("downloads:changed", load);
    return () => {
      active = false;
      window.removeEventListener("downloads:changed", load);
    };
  }, [owner, revision]);
  if (!playlists.length) return null;
  return (
    <section className="px-3 pb-5" aria-label={uiLabel("Downloaded playlists")}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-text-secondary">
        <Download2Line size={16} />
        <UiText id="b176b13dd029" />
      </h2>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {playlists.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() =>
              navigate(`/library/playlist?id=${encodeURIComponent(p.id)}`)
            }
            className="flex min-w-[200px] max-w-[280px] items-center gap-3 rounded-2xl border border-white/[.06] bg-bg-elevated/50 px-4 py-3 text-left transition-colors hover:bg-bg-elevated"
          >
            <Download2Line size={22} className="shrink-0 text-text-secondary" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-text-primary">
                {p.title}
              </span>
              <span className="block text-xs text-text-tertiary">
                {p.completedIds.length}/{p.tracks.length}{" "}
                <UiText id="213c5ffb85b6" />
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
