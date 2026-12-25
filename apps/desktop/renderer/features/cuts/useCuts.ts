import { useSyncExternalStore } from "react";
import {
  playerEngine,
  type PlayerState,
} from "@/features/player/engine/playerEngine";
import { cutsOf, subscribeCuts, type Cut } from "./cutStore";

export function useCuts(trackId: string | null | undefined): Cut[] {
  const get = () => cutsOf(trackId);
  return useSyncExternalStore(subscribeCuts, get, get);
}

const subscribe = (listener: () => void) => playerEngine.subscribe(listener);

/** one thing about the player, `read` has to give the same value until it changes */
export function usePlaying<T>(read: (state: PlayerState) => T): T {
  const get = () => read(playerEngine.getSnapshot());
  return useSyncExternalStore(subscribe, get, get);
}
