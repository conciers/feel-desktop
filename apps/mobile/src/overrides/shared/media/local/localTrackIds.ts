export {
  isLocalTrackId,
  localFileId,
  toLocalTrackId,
} from "@/shared/media/local/localTrackIds";
import { localFileId } from "@/shared/media/local/localTrackIds";

// a webview treats custom schemes as foreign origins and refuses cors media
// from them, so imported songs are served from the app's own origin
export const localTrackAudioUrl = (trackId: string): string =>
  `${location.origin}/_feel/local/audio/${localFileId(trackId)}`;
export const localTrackCoverUrl = (fileId: string): string =>
  `${location.origin}/_feel/local/cover/${fileId}`;
