import { useEffect, useState } from "react";
import { useAuthStore } from "@/features/auth";
import { api, toClientTrack } from "@/shared/api";
import { offlineDb, type OfflinePlaylist } from "@/shared/storage/offlineDb";
import {
  useDownloads,
  downloadPlaylist,
  cancelPlaylistDownload,
  removePlaylistDownload,
} from "./downloadManager";
import {
  useToast,
  Button,
  HERO_BUTTON_CLASS,
  HERO_GLASS_BUTTON_CLASS,
} from "@/shared/ui";
import { Download2Line, CheckLine } from "@mingcute/react";
import type { Track } from "@/shared/types";
export function PlaylistDownloadButton({
  playlist,
}: {
  playlist: {
    id: string;
    title: string;
    description?: string;
    coverUrl: string;
    coverUrls: string[];
    tracks: Track[];
  };
}) {
  const owner = useAuthStore((s) => s.user?.id);
  const key = owner ? offlineDb.key(owner, playlist.id) : "";
  const job = useDownloads((s) => s.jobs[key]);
  const revision = useDownloads((s) => s.revision);
  const [saved, setSaved] = useState<OfflinePlaylist | null>(null);
  const [preparing, setPreparing] = useState(false);
  const { toast } = useToast();
  useEffect(() => {
    let active = true;
    if (owner)
      void offlineDb
        .getPlaylist(owner, playlist.id)
        .then((p) => {
          if (active) setSaved(p);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [owner, playlist.id, revision]);
  const busy = job?.status === "queued" || job?.status === "downloading";
  const complete = Boolean(
    saved &&
    !saved.failedIds.length &&
    saved.completedIds.length === saved.tracks.length,
  );
  const begin = async () => {
    if (!owner || !navigator.onLine) {
      toast("Connect to the internet to download this playlist.", "info");
      return;
    }
    setPreparing(true);
    try {
      let tracks = playlist.tracks;
      if (playlist.id === "likes") {
        tracks = [];
        let cursor: string | undefined;
        do {
          const page = await api.listLikedTracks(100, cursor);
          tracks.push(...page.items.map((i) => toClientTrack(i.track)));
          cursor = page.nextCursor || undefined;
        } while (cursor);
      } else {
        const full = await api.getUserPlaylist(playlist.id);
        tracks = full.items.map((i) => ({
          ...toClientTrack(i.track),
          playlistItemId: i.id,
          addedAt: i.addedAt,
        }));
      }
      if (!tracks.length)
        throw new Error("This playlist has no tracks to download.");
      setPreparing(false);
      await downloadPlaylist({ ...playlist, tracks, key, ownerId: owner });
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Download could not start.",
        "error",
      );
    } finally {
      setPreparing(false);
    }
  };
  const label = preparing
    ? "Downloading..."
    : busy
      ? `Downloading ${job.status === "downloading" ? Math.min(job.completed + 1, job.total) : job.completed} out of ${job.total}`
      : complete
        ? "Remove download"
        : saved
          ? "Retry download"
          : "Download";
  return (
    <div className="feel-download relative h-[32px] w-[52px] shrink-0">
      <Button
        variant="secondary"
        disabled={preparing || !owner}
        aria-label={label}
        title={busy ? `${label} - Click to cancel` : label}
        onClick={() => {
          if (busy) cancelPlaylistDownload(key);
          else if (complete && owner)
            void removePlaylistDownload(owner, playlist.id).catch(() =>
              toast("Could not remove the download.", "error"),
            );
          else void begin();
        }}
        className={`${HERO_BUTTON_CLASS} ${HERO_GLASS_BUTTON_CLASS} text-text-primary !w-[52px] !p-0`}
      >
        {complete && !busy ? (
          <CheckLine size={18} />
        ) : (
          <Download2Line size={18} />
        )}
      </Button>
      {(busy || preparing) && (
        <span
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute bottom-[calc(100%+8px)] left-0 z-30 whitespace-nowrap rounded-[9px] border border-white/10 bg-black/80 px-3 py-2 text-xs font-medium tabular-nums text-white shadow-lg backdrop-blur-xl"
        >
          {label}
        </span>
      )}
      {job?.error && (
        <span
          role="status"
          className="absolute left-0 top-[calc(100%+8px)] z-30 w-64 rounded-lg bg-black/85 px-3 py-2 text-xs text-white"
        >
          {job.error}
        </span>
      )}
    </div>
  );
}
