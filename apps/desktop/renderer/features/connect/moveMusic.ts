import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { isLocalTrackId } from "@/shared/media/local";
import { showToast } from "@/shared/ui/Toast";
import type { Track } from "@/shared/types";
import { chooseDevice, controlRemote, useConnectStore } from "./connectStore";
import { sendCommand } from "./devices";
import { isOff, whenLoaded } from "./handover";
import { isLinked, prepareOverLink } from "./link";
import { playThere } from "./remoteEngine";
import { positionAt } from "./remotePlayer";
import { remoteTrackSnapshot } from "./trackSnapshot";
import type { ConnectDevice } from "./types";

/** below this a jump is just noise, the song starts from the top */
const WORTH_SEEKING_MS = 3_000;

interface Music {
  track: Track;
  queue: Track[];
  index: number;
  positionMs: number;
}

const plays = (status: string) => status === "playing" || status === "loading";

function musicHere(): Music | null {
  const { status, currentTrack, queue, currentIndex, positionMs } =
    usePlayerStore.getState();
  if (!currentTrack || !plays(status)) return null;
  const audio = document.getElementById("feel-audio");
  return {
    track: currentTrack,
    queue,
    index: currentIndex,
    positionMs:
      audio instanceof HTMLAudioElement && audio.currentTime > 0
        ? audio.currentTime * 1_000
        : positionMs,
  };
}

function musicThere(): Music | null {
  const { remote } = useConnectStore.getState();
  if (!remote?.track || !plays(remote.status)) return null;
  return {
    track: remote.track,
    queue: remote.queue.length ? remote.queue : [remote.track],
    index: Math.max(0, remote.currentIndex),
    positionMs: positionAt(remote, performance.now()),
  };
}

function pause(device: ConnectDevice): void {
  void sendCommand(device.id, { type: "pause" }).catch(() =>
    showToast(`Could not pause ${device.name}.`, "error"),
  );
}

const seekThere = (positionMs: number) =>
  controlRemote(
    { type: "seek", payload: { positionMs: Math.round(positionMs) } },
    { positionMs },
  );

/** a newer choice makes an older one stop waiting */
let moves = 0;

/** the list is open, so this song may be wanted somewhere else in a moment */
export function prepareMove(): void {
  const { devices, target } = useConnectStore.getState();
  const music = musicHere() ?? musicThere();
  if (!music || isLocalTrackId(music.track.id)) return;
  if (target) thisDevicePlayer.prepare(music.track);
  for (const { id } of devices)
    if (id !== target?.id)
      prepareOverLink(id, remoteTrackSnapshot(music.track));
}

/** picking a device takes the music along, like walking to the other room */
export async function switchHere(): Promise<void> {
  const move = ++moves;
  const { target } = useConnectStore.getState();
  const music = musicThere();
  if (target && music && isLocalTrackId(music.track.id)) {
    showToast(`This song is a file on ${target.name}.`, "info", {
      description: "It can only play there.",
    });
    return;
  }
  const direct = target !== null && isLinked(target.id);
  const there = useConnectStore.getState().remote;
  chooseDevice("here");
  if (!target || !music) return;
  // without a direct line it takes a while to get there
  if (!direct) pause(target);
  playHere(music);
  if (!direct) return;
  const status = await whenLoaded(
    () => usePlayerStore.getState().status,
    (listener) => usePlayerStore.subscribe(listener),
  );
  if (move !== moves) return;
  if (status === "error") return;
  pause(target);
  const audio = document.getElementById("feel-audio");
  if (status !== "playing" || !(audio instanceof HTMLAudioElement)) return;
  const position = positionAt(there!, performance.now());
  if (isOff(position, audio.currentTime * 1_000))
    thisDevicePlayer.seek(position);
}

function playHere({ track, queue, index, positionMs }: Music): void {
  const player = usePlayerStore.getState();
  if (player.currentTrack?.id === track.id && player.status === "paused") {
    // it is loaded already, only the place in it is another one
    player.setQueue(queue);
    player.setCurrentTrack(player.currentTrack, index);
    thisDevicePlayer.seek(positionMs, true);
    thisDevicePlayer.resume();
    return;
  }
  void thisDevicePlayer.playTrack(track, queue, "Feel Connect", null, index);
  if (positionMs > WORTH_SEEKING_MS) thisDevicePlayer.seek(positionMs);
}

/** this computer's music, or that of the device it controls, goes to `id` */
export async function switchTo(id: string): Promise<void> {
  const move = ++moves;
  const { target } = useConnectStore.getState();
  if (target?.id === id) return chooseDevice(id);
  const own = musicHere();
  const music = own ?? musicThere();
  if (music && isLocalTrackId(music.track.id)) {
    showToast("This song is a file, it cannot move to another device.", "info");
    return;
  }
  const direct = isLinked(id);
  const stopOld = () => {
    if (own) thisDevicePlayer.pause();
    else if (target) pause(target);
  };
  chooseDevice(id);
  if (!music || useConnectStore.getState().target?.id !== id) return;
  if (own && !direct) stopOld();
  const arrived = await playThere(
    music.track,
    music.queue,
    music.index,
    music.positionMs,
  );
  if (move !== moves) return;
  if (!arrived) {
    // the music does not have to stop because the other device is gone
    chooseDevice("auto");
    if (own && !direct) thisDevicePlayer.resume();
    return;
  }
  if (!direct) {
    if (!own) stopOld();
    if (music.positionMs > WORTH_SEEKING_MS) await seekThere(music.positionMs);
    return;
  }
  const status = await whenLoaded(
    () => useConnectStore.getState().remote?.status,
    (listener) => useConnectStore.subscribe(listener),
  );
  if (move !== moves) return;
  if (status === "error") {
    showToast("This song does not play there.", "error");
    if (own) chooseDevice("here");
    return;
  }
  const position = own ? musicHere()?.positionMs : undefined;
  stopOld();
  const { remote } = useConnectStore.getState();
  if (
    status === "playing" &&
    position !== undefined &&
    remote &&
    isOff(position, positionAt(remote, performance.now()))
  )
    await seekThere(position);
}
