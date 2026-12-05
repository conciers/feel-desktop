import { usePlayerStore } from "@/features/player/store/playerStore";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { getAuthSession } from "@/shared/api/auth-session";
import { offlineDb } from "@/shared/storage/offlineDb";
import { downloadPlaylist } from "./downloadManager";
import { isLocalTrackId } from "@/shared/media/local";
let started = false,
  sequence: Promise<unknown> = Promise.resolve();
const attempted = new Map<string, number>();
export function initAutoDownload() {
  if (started) return;
  started = true;
  usePlayerStore.subscribe((state) => {
    const track = state.currentTrack,
      owner = getAuthSession()?.user?.id;
    if (
      !owner ||
      !track ||
      isLocalTrackId(track.id) ||
      state.status !== "playing" ||
      state.positionMs < 3000 ||
      !usePersonalization.getState().autoDownload ||
      !navigator.onLine
    )
      return;
    const key = owner + ":" + track.id;
    if (Date.now() - (attempted.get(key) || 0) < 300000) return;
    attempted.set(key, Date.now());
    sequence = sequence
      .catch(() => {})
      .then(async () => {
        if (!usePersonalization.getState().autoDownload) return;
        const id = "auto-downloads",
          key = offlineDb.key(owner, id),
          old = await offlineDb.getPlaylist(owner, id);
        if (
          old?.completedIds.includes(track.id) &&
          (await offlineDb.getAudio(track.id))
        )
          return;
        const tracks = [
          ...(old?.tracks || []).filter((t) => t.id !== track.id),
          track,
        ];
        await downloadPlaylist({
          key,
          id,
          ownerId: owner,
          title: "Auto-downloads",
          coverUrl: track.coverUrl || "",
          coverUrls: [],
          tracks,
        });
      })
      .catch(() => {});
  });
}
