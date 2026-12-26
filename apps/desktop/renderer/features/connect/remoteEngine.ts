import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { FLAT_EQ } from "@/features/player/engine/equalizer";
import { remoteTrackSnapshot } from "./trackSnapshot";
import { api } from "@/shared/api";
import { toClientTrack } from "@/shared/api/track";
import { isLocalTrackId } from "@/shared/media/local";
import { showToast } from "@/shared/ui/Toast";
import type { Track } from "@/shared/types";
import { controlRemote, useConnectStore } from "./connectStore";

type Engine = typeof thisDevicePlayer;
type RemoteRoutes = {
  [K in keyof Engine]?: Engine[K] extends (...args: infer A) => unknown
    ? (...args: A) => unknown
    : never;
};

const QUEUE_LIMIT = 100;

/** the wire allows 100 songs, keep the ones from the picked song onwards */
export function queueWindow(queue: Track[], index: number): Track[] {
  if (queue.length <= QUEUE_LIMIT) return queue;
  const start = Math.min(
    Math.max(0, index - 10),
    Math.max(0, queue.length - QUEUE_LIMIT),
  );
  return queue.slice(start, start + QUEUE_LIMIT);
}

const remote = () => useConnectStore.getState().remote;
const targetName = () =>
  useConnectStore.getState().target?.name ?? "the other device";

function sendable(tracks: Track[]): Track[] {
  return tracks.filter((track) => track.id && !isLocalTrackId(track.id));
}

/** most play buttons empty the queue first, the new songs replace it anyway */
let clearing: number | undefined;

export async function playThere(
  track: Track,
  queue: Track[] = [track],
  index?: number,
  positionMs = 0,
): Promise<boolean> {
  if (isLocalTrackId(track.id)) {
    showToast("This song only exists on this computer.", "info", {
      description: `Switch playback to this computer to play it.`,
    });
    return false;
  }
  clearTimeout(clearing);
  const list = sendable(queue.length ? queue : [track]);
  // files of this computer are left out, so the place in the list can change
  const at =
    index !== undefined && list[index]?.id === track.id
      ? index
      : list.findIndex((item) => item.id === track.id);
  const window = queueWindow(list, Math.max(0, at));
  return controlRemote(
    {
      type: "playTrack",
      payload: {
        track: remoteTrackSnapshot(track),
        queue: window.map(remoteTrackSnapshot),
        // only a direct line carries it, the server knows no such thing
        ...(positionMs > 0 ? { positionMs: Math.round(positionMs) } : {}),
      },
    },
    {
      track,
      queue: window,
      status: "loading",
      positionMs,
      durationMs: track.durationMs,
    },
  );
}

const shuffled = (tracks: Track[]): Track[] => {
  const result = [...tracks];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
};

function step(direction: 1 | -1) {
  const now = remote();
  if (!now) return {};
  const next = now.queue[now.currentIndex + direction];
  return next && !now.shuffle
    ? {
        track: next,
        positionMs: 0,
        durationMs: next.durationMs,
        status: "loading" as const,
      }
    : { positionMs: 0 };
}

// a drag fires many times a second and the server allows 120 commands a minute
const SLIDE_MS = 350;
const sliding = new Map<string, { last: number; timer?: number }>();

function slide(key: string, send: () => void): void {
  const entry = sliding.get(key) ?? { last: 0 };
  sliding.set(key, entry);
  clearTimeout(entry.timer);
  const wait = SLIDE_MS - (performance.now() - entry.last);
  const run = () => {
    entry.last = performance.now();
    send();
  };
  if (wait <= 0) run();
  else entry.timer = window.setTimeout(run, wait);
}

function slideTo(
  type: string,
  key: "volume" | "playbackRate" | "pitchSemitones",
  payloadKey: string,
  value: number,
): void {
  const snapshot = remote();
  if (snapshot)
    useConnectStore.setState({ remote: { ...snapshot, [key]: value } });
  slide(
    type,
    () =>
      void controlRemote(
        { type, payload: { [payloadKey]: value } },
        { [key]: value },
      ),
  );
}

export const remoteRoutes: RemoteRoutes = {
  snapshotQueue: () => [...(remote()?.queue ?? [])],
  // the equalizer lives in this computer's settings and is sent along
  setEqGains: (gains) => {
    thisDevicePlayer.setEqGains(gains);
    sendRemoteEq(gains);
  },
  setIsEqEnabled: (enabled) => {
    thisDevicePlayer.setIsEqEnabled(enabled);
    sendRemoteEq(enabled ? thisDevicePlayer.getSnapshot().eqGains : FLAT_EQ);
  },
  playTrack: (track, queue, _context, _cover, index) =>
    playThere(track, queue, index),
  playShuffled: (tracks) => {
    const list = shuffled(sendable(tracks));
    return list[0] ? playThere(list[0], list, 0) : Promise.resolve();
  },
  startRadioStation: async (track) => {
    const { items } = await api.getRadio(track.id, { k: 40, history: [] });
    await playThere(track, [
      track,
      ...items
        .map((item) => toClientTrack(item))
        .filter((item) => item.id !== track.id),
    ]);
  },
  pause: () => void controlRemote({ type: "pause" }, { status: "paused" }),
  resume: () => void controlRemote({ type: "play" }, { status: "playing" }),
  togglePlayPause: () =>
    remote()?.status === "playing"
      ? void controlRemote({ type: "pause" }, { status: "paused" })
      : void controlRemote({ type: "play" }, { status: "playing" }),
  skipNext: () => controlRemote({ type: "next" }, step(1)),
  skipPrevious: () =>
    controlRemote(
      { type: "previous" },
      (remote()?.positionMs ?? 0) > 3_000 ? { positionMs: 0 } : step(-1),
    ),
  seek: (positionMs) => {
    const position = Math.max(0, Math.round(positionMs));
    void controlRemote(
      { type: "seek", payload: { positionMs: position } },
      { positionMs: position },
    );
  },
  setVolume: (volume) => slideTo("setVolume", "volume", "volume", volume),
  setVolumeSmooth: (volume) => slideTo("setVolume", "volume", "volume", volume),
  setPlaybackRate: (rate) => slideTo("setRate", "playbackRate", "rate", rate),
  setPitchSemitones: (semitones) =>
    slideTo("setPitch", "pitchSemitones", "semitones", semitones),
  resetSpeedAndPitch: () => {
    void controlRemote(
      { type: "setRate", payload: { rate: 1 } },
      { playbackRate: 1 },
    );
    void controlRemote(
      { type: "setPitch", payload: { semitones: 0 } },
      { pitchSemitones: 0 },
    );
  },
  setRepeat: (mode) =>
    void controlRemote(
      { type: "setRepeat", payload: { mode } },
      { repeat: mode },
    ),
  setShuffle: (enabled) =>
    void controlRemote(
      { type: "setShuffle", payload: { enabled } },
      { shuffle: enabled },
    ),
  addToQueue: (track) => {
    if (isLocalTrackId(track.id)) return void playThere(track);
    const queue = remote()?.queue ?? [];
    void controlRemote(
      { type: "queueTrack", payload: { track: remoteTrackSnapshot(track) } },
      { queue: [...queue, track].slice(0, QUEUE_LIMIT) },
    );
  },
  playNext: (track) => {
    if (isLocalTrackId(track.id)) return void playThere(track);
    const queue = [...(remote()?.queue ?? [])];
    queue.splice((remote()?.currentIndex ?? -1) + 1, 0, track);
    void controlRemote(
      { type: "playNext", payload: { track: remoteTrackSnapshot(track) } },
      { queue: queue.slice(0, QUEUE_LIMIT) },
    );
  },
  clearQueue: () => {
    clearTimeout(clearing);
    clearing = window.setTimeout(() => {
      const now = remote();
      void controlRemote(
        { type: "clearQueue" },
        { queue: now?.track ? [now.track] : [] },
      );
    });
  },
  removeFromQueue: (index) => {
    const queue = remote()?.queue ?? [];
    const track = queue[index];
    if (!track) return null;
    void controlRemote(
      { type: "removeQueueTrack", payload: { index } },
      { queue: queue.filter((_, at) => at !== index) },
    );
    // there is no "insert here" command, undo puts the song next instead
    return () => remoteRoutes.playNext!(track);
  },
  reorderQueue: () =>
    showToast(`The queue on ${targetName()} can be reordered there.`, "info"),
};

/** eq values travel one way: the other device never reports its curve back */
function sendRemoteEq(gains: number[]): void {
  slide(
    "setEq",
    () => void controlRemote({ type: "setEq", payload: { gains } }),
  );
}
