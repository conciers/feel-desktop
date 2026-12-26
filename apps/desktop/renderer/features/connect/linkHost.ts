import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { toClientTrack } from "@/shared/api/track";
import {
  desktopConnect,
  executeRemoteCommand,
  ownState,
  remoteTrackSnapshot,
} from "./desktopConnect";
import type { LinkHost } from "./link";
import type { Track } from "@/shared/types";

/** the store counts in steps, a bigger one is somebody moving the song */
const JUMP_MS = 1_200;
const MOST_QUEUE = 100;

let queue: { of: Track[]; sent: object[] } | null = null;

function sentQueue(): object[] {
  const of = usePlayerStore.getState().queue;
  if (queue?.of !== of)
    queue = { of, sent: of.slice(0, MOST_QUEUE).map(remoteTrackSnapshot) };
  return queue.sent;
}

/** the audio element knows it better than the store */
function positionMs(): number {
  const state = usePlayerStore.getState();
  const audio = document.getElementById("feel-audio");
  return state.status === "playing" &&
    audio instanceof HTMLAudioElement &&
    !audio.seeking &&
    audio.currentTime > 0
    ? Math.round(audio.currentTime * 1_000)
    : state.positionMs;
}

/** this device's player, for the ones that are linked to it */
export const linkHost = (): LinkHost => ({
  id: () => desktopConnect.id,
  state: () => ({
    ...ownState(),
    positionMs: positionMs(),
    queue: sentQueue(),
  }),
  watch: (listener) =>
    usePlayerStore.subscribe((state, previous) => {
      if (
        state.status !== previous.status ||
        state.currentTrack !== previous.currentTrack ||
        state.queue !== previous.queue ||
        state.volume !== previous.volume ||
        state.playbackRate !== previous.playbackRate ||
        state.pitchSemitones !== previous.pitchSemitones ||
        state.repeat !== previous.repeat ||
        state.shuffle !== previous.shuffle ||
        state.durationMs !== previous.durationMs ||
        Math.abs(state.positionMs - previous.positionMs) > JUMP_MS
      )
        listener();
    }),
  execute: ({ type, payload }) => executeRemoteCommand({ type, payload }),
  prepare: (track) => thisDevicePlayer.prepare(toClientTrack(track)),
  tell: () => desktopConnect.tellNow(),
});
