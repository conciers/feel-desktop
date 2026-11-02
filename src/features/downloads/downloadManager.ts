import { create } from "zustand";
import { offlineDb, type OfflinePlaylist } from "@/shared/storage/offlineDb";
import { feelDb } from "@/shared/storage";
import { isStandaloneAudioFile } from "@/shared/storage/audioFormat";
import { resolvePlaybackStream } from "@/features/player/engine/streamResolver";
import { downloadAudioBytes } from "@/shared/youtube";
import { isLocalTrackId } from "@/shared/media/local";
export interface DownloadJob {
  status: "queued" | "downloading" | "done" | "cancelled" | "error";
  completed: number;
  total: number;
  error?: string;
}
export const useDownloads = create<{
  jobs: Record<string, DownloadJob>;
  revision: number;
}>(() => ({ jobs: {}, revision: 0 }));
const controllers = new Map<string, AbortController>();
let queue: Promise<unknown> = Promise.resolve();
function emit(key: string, job: DownloadJob) {
  useDownloads.setState((s) => ({
    jobs: { ...s.jobs, [key]: job },
    revision: s.revision + 1,
  }));
}
export function cancelPlaylistDownload(key: string) {
  controllers.get(key)?.abort();
}
export async function removePlaylistDownload(owner: string, id: string) {
  const key = offlineDb.key(owner, id);
  controllers.get(key)?.abort();
  // Finish an in-flight disk write before removing the manifest and its audio.
  await queue.catch(() => {});
  await offlineDb.removePlaylist(owner, id);
  useDownloads.setState((s) => {
    const jobs = { ...s.jobs };
    delete jobs[key];
    return { jobs, revision: s.revision + 1 };
  });
  window.dispatchEvent(new Event("downloads:changed"));
}
export function downloadPlaylist(
  input: Omit<OfflinePlaylist, "completedIds" | "failedIds" | "updatedAt">,
): Promise<void> {
  if (controllers.has(input.key)) return Promise.resolve();
  const controller = new AbortController();
  controllers.set(input.key, controller);
  emit(input.key, {
    status: "queued",
    completed: 0,
    total: input.tracks.length,
  });
  const task = async () => {
    const manifest: OfflinePlaylist = {
      ...input,
      completedIds: [],
      failedIds: [],
      updatedAt: new Date().toISOString(),
    };
    const progress = (status: DownloadJob["status"], error?: string) =>
      emit(input.key, {
        status,
        completed: manifest.completedIds.length,
        total: input.tracks.length,
        error,
      });
    try {
      await offlineDb.putPlaylist(manifest);
      await navigator.storage?.persist?.().catch(() => false);
      for (const track of input.tracks) {
        if (controller.signal.aborted) break;
        progress("downloading");
        try {
          let saved = await offlineDb.getAudio(track.id);
          if (!saved && !isLocalTrackId(track.id)) {
            let blob = (await feelDb.getAudio(track.id))?.blob;
            if (
              !blob ||
              !isStandaloneAudioFile(
                new Uint8Array(await blob.slice(0, 16).arrayBuffer()),
              )
            ) {
              const stream = await resolvePlaybackStream(
                track,
                controller.signal,
                { progressive: false },
              );
              try {
                if (stream.blob) blob = stream.blob;
                else if (stream.completed) blob = await stream.completed;
                else {
                  const bytes = await downloadAudioBytes(stream.url, {
                    signal: controller.signal,
                    contentLength: stream.contentLength,
                  });
                  if (!bytes)
                    throw new Error("The audio download was incomplete.");
                  blob = new Blob([bytes], {
                    type: stream.mimeType || "audio/webm",
                  });
                }
              } finally {
                stream.release?.();
              }
            }
            if (controller.signal.aborted) break;
            if (
              !blob?.size ||
              !isStandaloneAudioFile(
                new Uint8Array(await blob.slice(0, 16).arrayBuffer()),
              )
            )
              throw new Error(
                "The provider did not return a playable audio file.",
              );
            let cover: Blob | undefined;
            if (track.coverUrl)
              try {
                const response = await fetch(track.coverUrl, {
                  credentials: "omit",
                  signal: AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(5000),
                  ]),
                });
                if (response.ok) {
                  const image = await response.blob();
                  if (image.type.startsWith("image/") && image.size < 5000000)
                    cover = image;
                }
              } catch {}
            if (controller.signal.aborted) break;
            saved = {
              trackId: track.id,
              blob,
              mimeType: blob.type || "audio/webm",
              byteSize: blob.size,
              savedAt: Date.now(),
              cover,
            };
            await offlineDb.putAudio(saved);
          }
          manifest.completedIds.push(track.id);
        } catch (error) {
          if (controller.signal.aborted) break;
          manifest.failedIds.push(track.id);
          if (
            error instanceof DOMException &&
            (error.name === "QuotaExceededError" ||
              error.name === "UnknownError")
          )
            throw error;
        }
        manifest.updatedAt = new Date().toISOString();
        await offlineDb.putPlaylist({
          ...manifest,
          completedIds: [...manifest.completedIds],
          failedIds: [...manifest.failedIds],
        });
        window.dispatchEvent(new Event("downloads:changed"));
      }
      progress(
        controller.signal.aborted
          ? "cancelled"
          : manifest.failedIds.length
            ? "error"
            : "done",
        manifest.failedIds.length
          ? `${manifest.failedIds.length} tracks could not be downloaded. You can retry.`
          : undefined,
      );
    } catch (error) {
      progress(
        "error",
        error instanceof Error ? error.message : "Could not save the playlist.",
      );
    } finally {
      controllers.delete(input.key);
      window.dispatchEvent(new Event("downloads:changed"));
    }
  };
  const pending = queue.then(task, task);
  queue = pending;
  return pending;
}
