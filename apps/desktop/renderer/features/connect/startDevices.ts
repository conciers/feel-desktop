import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { chooseDevice, startConnect } from "./connectStore";
import { connectHooks } from "./devices";
import { remoteRoutes } from "./remoteEngine";

export interface DeviceSwitching {
  /** the devices of this account came in, with the notes in their queues */
  onDevices: (hook: NonNullable<typeof connectHooks.onDevices>) => void;
  /** another device moved its music to this computer */
  playsHere: () => void;
}

/** shows and controls the player of another device of the same account */
export function startDevices(): DeviceSwitching {
  startConnect(remoteRoutes, (track) => thisDevicePlayer.showLyricsFor(track));
  return {
    onDevices: (hook) => {
      connectHooks.onDevices = hook;
    },
    playsHere: () => chooseDevice("here"),
  };
}
