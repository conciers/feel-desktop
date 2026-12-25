import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { skipCuts } from "./cutSkipper";

let started = false;

/** from now on the player of this device leaves the cut parts out */
export function startCuts(): void {
  const audio = document.getElementById("feel-audio");
  if (started || !(audio instanceof HTMLAudioElement)) return;
  started = true;
  skipCuts({
    audio,
    trackId: () => thisDevicePlayer.getSnapshot().currentTrack?.id,
    finish: () => void thisDevicePlayer.skipNext(true),
  });
}
