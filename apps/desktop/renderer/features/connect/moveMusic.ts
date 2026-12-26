import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { isLocalTrackId } from "@/shared/media/local";
import { showToast } from "@/shared/ui/Toast";
import type { Track } from "@/shared/types";
import { chooseDevice, controlRemote, useConnectStore } from "./connectStore";
import { sendCommand } from "./devices";
import { playThere } from "./remoteEngine";
import { positionAt } from "./remotePlayer";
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

/** picking a device takes the music along, like walking to the other room */
export async function switchHere(): Promise<void> {
  const { target } = useConnectStore.getState();
  const music = musicThere();
  if (target && music && isLocalTrackId(music.track.id)) {
    showToast(`This song is a file on ${target.name}.`, "info", {
      description: "It can only play there.",
    });
    return;
  }
  chooseDevice("here");
  if (!target || !music) return;
  pause(target);
  const { track, queue, index, positionMs } = music;
  const player = usePlayerStore.getState();
  if (player.currentTrack?.id === track.id && player.status === "paused") {
    // it is loaded already, only the place in it is another one
    player.setQueue(queue);
    player.setCurrentTrack(player.currentTrack, index);
    thisDevicePlayer.seek(positionMs, true);
    thisDevicePlayer.resume();
    return;
  }
  const started = thisDevicePlayer.playTrack(
    track,
    queue,
    "Feel Connect",
    null,
    index,
  );
  if (positionMs > WORTH_SEEKING_MS) thisDevicePlayer.seek(positionMs);
  await started;
}

/** this computer's music, or that of the device it controls, goes to `id` */
export async function switchTo(id: string): Promise<void> {
  const { target } = useConnectStore.getState();
  if (target?.id === id) return chooseDevice(id);
  const own = musicHere();
  const music = own ?? musicThere();
  if (music && isLocalTrackId(music.track.id)) {
    showToast("This song is a file, it cannot move to another device.", "info");
    return;
  }
  chooseDevice(id);
  if (!music || useConnectStore.getState().target?.id !== id) return;
  if (own) thisDevicePlayer.pause();
  const arrived = await playThere(music.track, music.queue, music.index);
  if (!arrived) {
    // the music does not have to stop because the other device is gone
    chooseDevice("auto");
    if (own) thisDevicePlayer.resume();
    return;
  }
  if (!own && target) pause(target);
  if (music.positionMs > WORTH_SEEKING_MS)
    await controlRemote(
      {
        type: "seek",
        payload: { positionMs: Math.round(music.positionMs) },
      },
      { positionMs: music.positionMs },
    );
}
