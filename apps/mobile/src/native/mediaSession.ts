import { isNative, notify, onNative } from "./host";

type Handler = ((details: MediaSessionActionDetails) => void) | null;

interface ArtworkEntry {
  src: string;
}

class PhoneMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: ArtworkEntry[];
  constructor(init: {
    title?: string;
    artist?: string;
    album?: string;
    artwork?: ArtworkEntry[];
  }) {
    this.title = init.title ?? "";
    this.artist = init.artist ?? "";
    this.album = init.album ?? "";
    this.artwork = init.artwork ?? [];
  }
}

/**
 * Android's webview ignores the Media Session api, so the lock screen, the
 * notification and headset buttons would stay empty. The player already talks
 * to navigator.mediaSession, this hands the same calls to the native session.
 */
export class PhoneMediaSession {
  private readonly handlers = new Map<string, Handler>();
  private currentMetadata: PhoneMediaMetadata | null = null;
  private state: MediaSessionPlaybackState = "none";

  constructor(
    private readonly send: (
      method: string,
      args: Record<string, unknown>,
    ) => void,
  ) {}

  get metadata() {
    return this.currentMetadata;
  }

  set metadata(next: PhoneMediaMetadata | null) {
    this.currentMetadata = next;
    this.send("media.metadata", {
      title: next?.title ?? "",
      artist: next?.artist ?? "",
      album: next?.album ?? "",
      artwork: next?.artwork.at(-1)?.src ?? "",
    });
  }

  get playbackState() {
    return this.state;
  }

  set playbackState(next: MediaSessionPlaybackState) {
    if (next === this.state) return;
    this.state = next;
    this.send("media.state", { state: next });
  }

  setActionHandler(action: string, handler: Handler) {
    this.handlers.set(action, handler);
  }

  setPositionState(state?: MediaPositionState) {
    this.send("media.position", {
      durationMs: Math.round((state?.duration ?? 0) * 1000) || 0,
      positionMs: Math.round((state?.position ?? 0) * 1000) || 0,
      rate: state?.playbackRate ?? 1,
    });
  }

  dispatch(details: MediaSessionActionDetails) {
    this.handlers.get(details.action)?.(details);
  }
}

export function installMediaSession(): void {
  if (!isNative()) return;
  const session = new PhoneMediaSession(notify);
  Object.defineProperty(navigator, "mediaSession", {
    value: session,
    configurable: true,
  });
  Object.defineProperty(window, "MediaMetadata", {
    value: PhoneMediaMetadata,
    configurable: true,
  });
  onNative("media.action", (details: MediaSessionActionDetails) =>
    session.dispatch(details),
  );
}
