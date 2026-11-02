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
import { useToast } from "@/shared/ui";
import {
  Download2Line,
  CheckLine,
  CloseLine,
  Delete2Line,
} from "@mingcute/react";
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
    ? "Preparingâ€¦"
    : busy
      ? `${job.completed}/${job.total} Â· Cancel`
      : complete
        ? "Downloaded"
        : saved
          ? `Retry download Â· ${saved.completedIds.length}/${saved.tracks.length}`
          : "Download";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={preparing || !owner}
          onClick={() =>
            busy
              ? cancelPlaylistDownload(key)
              : complete
                ? undefined
                : void begin()
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[.07] px-4 text-[13px] font-medium text-text-primary transition-colors hover:bg-white/[.12] disabled:opacity-40"
          title={
            complete
              ? "Saved on this PC for offline playback"
              : busy
                ? "Cancel download"
                : "Save this playlist on this PC"
          }
        >
          {busy ? (
            <CloseLine size={16} />
          ) : complete ? (
            <CheckLine size={16} />
          ) : (
            <Download2Line size={16} />
          )}
          {label}
        </button>
        {saved && !busy && (
          <button
            type="button"
            aria-label="Remove playlist download"
            title="Remove downloaded files from this PC"
            onClick={() =>
              owner &&
              void removePlaylistDownload(owner, playlist.id).catch(() =>
                toast("Could not remove the download.", "error"),
              )
            }
            className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:bg-white/10"
          >
            <Delete2Line size={16} />
          </button>
        )}
      </div>
      {job?.error && (
        <span role="status" className="max-w-72 text-xs text-text-tertiary">
          {job.error}
        </span>
      )}
    </div>
  );
}
