import { getAuthSession, getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import { toClientTrack } from "@/shared/api/track";
import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { isLinked, linkHooks } from "./link";
import { isWindowVisible } from "@/shared/utils/windowVisibility";
import { remoteTrackSnapshot } from "./trackSnapshot";

export interface RemoteCommand {
  id: number;
  type: string;
  payload: Record<string, any>;
}
export { remoteTrackSnapshot };

export async function executeRemoteCommand(
  command: Omit<RemoteCommand, "id"> & { id?: number },
) {
  const p = command.payload ?? {};
  if (command.type === "play" || command.type === "playTrack")
    connectOptions.onPlayHere?.();
  switch (command.type) {
    case "play":
      thisDevicePlayer.resume();
      break;
    case "pause":
      thisDevicePlayer.pause();
      break;
    case "next":
      void thisDevicePlayer.skipNext();
      break;
    case "previous":
      void thisDevicePlayer.skipPrevious();
      break;
    case "seek":
      thisDevicePlayer.seek(p.positionMs);
      break;
    case "setVolume":
      thisDevicePlayer.setVolume(p.volume);
      break;
    case "setRate":
      thisDevicePlayer.setPlaybackRate(p.rate);
      break;
    case "setPitch":
      thisDevicePlayer.setPitchSemitones(p.semitones);
      break;
    case "setRepeat":
      thisDevicePlayer.setRepeat(p.mode);
      break;
    case "setShuffle":
      thisDevicePlayer.setShuffle(p.enabled);
      break;
    case "setEq":
      thisDevicePlayer.setIsEqEnabled(true);
      thisDevicePlayer.setEqGains(p.gains);
      break;
    case "playTrack": {
      const song = toClientTrack(p.track);
      void thisDevicePlayer.playTrack(
        song,
        Array.isArray(p.queue) ? p.queue.map(toClientTrack) : [song],
        "Feel Connect",
      );
      if (p.positionMs > 0) thisDevicePlayer.seek(p.positionMs);
      break;
    }
    case "queueTrack":
      thisDevicePlayer.addToQueue(toClientTrack(p.track));
      break;
    case "playNext":
      thisDevicePlayer.playNext(toClientTrack(p.track));
      break;
    case "removeQueueTrack":
      thisDevicePlayer.removeFromQueue(p.index);
      break;
    case "clearQueue":
      thisDevicePlayer.clearQueue();
      break;
    case "like": {
      const access = await getValidAccessToken();
      if (!access) throw Error("Sign in again to like tracks.");
      const r = await fetch(
        `${getApiBaseUrl()}/v1/me/library/tracks/${encodeURIComponent(p.track.id)}`,
        {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${access}`,
          },
          body: JSON.stringify({ track: p.track }),
        },
      );
      if (!r.ok) throw Error("Could not like this track.");
      window.dispatchEvent(new Event("library:changed"));
      break;
    }
    default:
      throw Error("Unknown remote control command.");
  }
}
/** signed out: only looks at the local session, nothing is sent */
const SIGNED_OUT_MS = 1_500;
const RETRY_MS = 10_000;
/** a new song passes through a few states, report it once */
const CHANGE_MS = 400;
/** the server skips reports that come too soon, a change is told again */
const TELL_FOR_MS = 7_000;
const TELL_MS = 2_500;
const MOST_QUEUE = 100;
/** with a second device around this one may be told to play at any moment */
const COMPANY_MS = 3_000;
const HIDDEN_COMPANY_MS = 6_000;
/** nobody is there, but it happens in this account */
const HIDDEN_ALONE_MS = 5_000;
const COMPANY_KEY = "feel_connect_company";
const REMEMBER_MS = 7 * 86_400_000;
/** at this pace the server says that somebody looks at this device */
const WATCHED_MS = 1_500;
const WATCHED_SYNC_MS = 800;
/** the server stores a report that acknowledges something at once */
const NO_COMMAND = { id: Number.MAX_SAFE_INTEGER, ok: true };
/** a running app reports at least every 15s */
const SILENT_MS = 30_000;

/** what the app around this can change, the phone does */
export const connectOptions: {
  /** pace for servers that do not suggest one */
  fallbackMs: number;
  /** the server's clock when it answered, with the local time before and after */
  onServerTime?: (server: number, sentAt: number, receivedAt: number) => void;
  /** how far this clock is ahead of the server's */
  onLead?: (lead: number) => void;
  /** goes along at the end of the queue, see accountSync.ts */
  notes?: () => Promise<object[]>;
  /** another device moved the music here, so this one is in control again */
  onPlayHere?: () => void;
} = { fallbackMs: 1_500 };

/** the server slows this down while nobody is controlling this device */
export function nextSyncDelay(suggested: unknown): number {
  return typeof suggested === "number" && Number.isFinite(suggested)
    ? Math.min(20_000, Math.max(1_000, suggested))
    : connectOptions.fallbackMs;
}

const hadCompany = () =>
  Date.now() - Number(localStorage.getItem(COMPANY_KEY) || 0) < REMEMBER_MS;

/** what plays on this device, for the others */
export function ownState() {
  const s = usePlayerStore.getState();
  return {
    status: s.status,
    track: s.currentTrack ? remoteTrackSnapshot(s.currentTrack) : null,
    positionMs: s.positionMs,
    durationMs: s.durationMs,
    volume: s.volume,
    rate: s.playbackRate,
    pitch: s.pitchSemitones,
    repeat: s.repeat,
    shuffle: s.shuffle,
  };
}

export class DesktopConnect {
  private active = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private changed = false;
  private unsubscribe: (() => void) | null = null;
  private acknowledge: Array<{ id: number; ok: boolean; error?: string }> = [];
  private tellUntil = 0;
  private deviceId = "";
  private name = "Feel on this computer";
  private userId = "";
  private seen = new Set<number>();
  private company = false;
  private urgent = false;
  get id() {
    return this.deviceId;
  }
  /** the devices of this account, as they were seen last */
  meet(devices: { id: string; ageMs?: number }[]) {
    const before = this.company;
    this.company = devices.some(
      ({ id, ageMs = 0 }) =>
        id !== this.deviceId && ageMs < SILENT_MS && !isLinked(id),
    );
    if (this.company) localStorage.setItem(COMPANY_KEY, String(Date.now()));
    if (this.company && !before && this.active && !this.inFlight)
      this.schedule(CHANGE_MS);
  }
  /** something for the other devices, they should hear it soon */
  nudge() {
    this.tellUntil = Date.now() + TELL_FOR_MS;
    this.changed = true;
    if (this.active && !this.inFlight) this.schedule(CHANGE_MS);
  }
  /** the others should have it now, not with the next report */
  tellNow() {
    this.urgent = true;
    this.changed = true;
    if (this.active && !this.inFlight) this.schedule(0);
  }
  start() {
    if (this.active) return;
    this.active = true;
    this.deviceId =
      localStorage.getItem("feel_connect_device_id") || crypto.randomUUID();
    localStorage.setItem("feel_connect_device_id", this.deviceId);
    void window.feelElectron?.getComputerName?.().then((name) => {
      this.name = name || this.name;
    });
    this.unsubscribe = usePlayerStore.subscribe((state, previous) => {
      if (
        state.status === previous.status &&
        state.currentTrack?.id === previous.currentTrack?.id
      )
        return;
      this.changed = true;
      if (!this.inFlight) this.schedule(CHANGE_MS);
    });
    void this.tick();
  }
  private schedule(delay: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = this.active ? setTimeout(() => void this.tick(), delay) : null;
  }
  stop() {
    this.active = false;
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
  async tick() {
    if (!this.active || this.inFlight) return;
    this.inFlight = true;
    this.changed = false;
    let delay = RETRY_MS;
    try {
      const session = getAuthSession();
      const owner = session?.user?.id;
      if (!owner) {
        delay = SIGNED_OUT_MS;
        return;
      }
      if (this.userId !== owner) {
        this.userId = owner;
        this.acknowledge = [];
        try {
          this.seen = new Set(
            JSON.parse(
              localStorage.getItem(`feel_connect_seen_${owner}`) || "[]",
            ),
          );
        } catch {
          this.seen = new Set();
        }
      }
      const token = await getValidAccessToken();
      if (!token || getAuthSession()?.user?.id !== owner) return;
      const s = usePlayerStore.getState();
      const notes = (await connectOptions.notes?.().catch(() => [])) ?? [];
      const acknowledged = this.acknowledge.splice(0, 24);
      const urgent = this.urgent;
      this.urgent = false;
      let response: Response;
      const sentAt = Date.now();
      try {
        response = await fetch(`${getApiBaseUrl()}/v1/connect/sync`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            deviceId: this.deviceId,
            name: this.name,
            platform: window.feelElectron?.platform || "desktop",
            acknowledge: urgent ? [...acknowledged, NO_COMMAND] : acknowledged,
            state: {
              ...ownState(),
              queue: [
                ...s.queue
                  .slice(0, MOST_QUEUE - notes.length)
                  .map(remoteTrackSnapshot),
                ...notes,
              ],
            },
          }),
          signal: AbortSignal.timeout(10000),
        });
      } catch (error) {
        this.acknowledge.unshift(...acknowledged);
        throw error;
      }
      if (!response.ok) {
        this.acknowledge.unshift(...acknowledged);
        return;
      }
      const receivedAt = Date.now();
      const data = (await response.json()) as {
        commands: RemoteCommand[];
        nextSyncMs?: number;
        serverTime?: number;
      };
      if (typeof data.serverTime === "number") {
        connectOptions.onServerTime?.(data.serverTime, sentAt, receivedAt);
        connectOptions.onLead?.((sentAt + receivedAt) / 2 - data.serverTime);
      }
      delay = nextSyncDelay(data.nextSyncMs);
      if (data.nextSyncMs === WATCHED_MS) {
        delay = WATCHED_SYNC_MS;
        linkHooks.look?.();
      } else if (this.company)
        delay = Math.min(
          delay,
          isWindowVisible() ? COMPANY_MS : HIDDEN_COMPANY_MS,
        );
      else if (hadCompany())
        delay = Math.min(
          delay,
          isWindowVisible() ? COMPANY_MS : HIDDEN_ALONE_MS,
        );
      if (Date.now() < this.tellUntil) delay = Math.min(delay, TELL_MS);
      if (getAuthSession()?.user?.id !== owner) return;
      for (const command of data.commands) {
        if (this.seen.has(command.id)) {
          this.acknowledge.push({ id: command.id, ok: true });
          continue;
        }
        // Persist receipt before non-idempotent commands such as Next, so an ACK retry never repeats them.
        this.seen.add(command.id);
        const saved = Array.from(this.seen).slice(-250);
        this.seen = new Set(saved);
        try {
          localStorage.setItem(
            `feel_connect_seen_${owner}`,
            JSON.stringify(saved),
          );
        } catch {
          /* In-memory deduplication remains active if storage is full. */
        }
        try {
          await executeRemoteCommand(command);
          this.acknowledge.push({ id: command.id, ok: true });
        } catch (error) {
          this.acknowledge.push({
            id: command.id,
            ok: false,
            error: error instanceof Error ? error.message : "Command failed",
          });
        }
      }
    } catch {
      /* Network loss leaves playback local and commands expire on the server. */
    } finally {
      this.inFlight = false;
      const soon = this.urgent ? 0 : CHANGE_MS;
      this.schedule(this.changed && delay !== RETRY_MS ? soon : delay);
    }
  }
}
export const desktopConnect = new DesktopConnect();
