import {
  playerEngine,
  thisDevicePlayer,
} from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { showToast } from "@/shared/ui/Toast";
import { sendCommand } from "./api";
import { chooseDevice, controlRemote, useConnectStore } from "./connectStore";
import { positionAt } from "./remotePlayer";

/** below this a jump is just noise, the song starts from the top */
const WORTH_SEEKING_MS = 3_000;

/** continues what plays right now on another device, and stops it here */
export async function moveMusic(to: "phone" | (string & {})): Promise<void> {
  const { target, remote } = useConnectStore.getState();
  if (to === "phone") {
    if (!target || !remote?.track) return;
    const position = positionAt(remote, performance.now());
    void sendCommand(target.id, { type: "pause" }).catch(() =>
      showToast(`Could not pause ${target.name}.`, "error"),
    );
    chooseDevice("phone");
    await thisDevicePlayer.playTrack(
      remote.track,
      remote.queue.length ? remote.queue : [remote.track],
    );
    if (position > WORTH_SEEKING_MS) thisDevicePlayer.seek(position);
    return;
  }
  const { currentTrack, queue, currentIndex, positionMs } =
    usePlayerStore.getState();
  if (!currentTrack) return;
  thisDevicePlayer.pause();
  chooseDevice(to);
  await playerEngine.playTrack(
    currentTrack,
    queue,
    null,
    null,
    currentIndex,
  );
  if (positionMs > WORTH_SEEKING_MS)
    await controlRemote(
      { type: "seek", payload: { positionMs: Math.round(positionMs) } },
      { positionMs },
    );
}
