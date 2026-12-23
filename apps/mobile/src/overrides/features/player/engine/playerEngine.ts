import { playerEngine as localEngine } from "@/features/player/engine/playerEngine";
import type { PlayerState } from "@/features/player/engine/playerEngine";
import { FLAT_EQ } from "@/features/player/engine/equalizer";
import { useConnectStore } from "~/connect/connectStore";
import {
  remoteRoutes,
  sendRemoteEq,
  type RemoteRoutes,
} from "~/connect/remoteEngine";
import type { RemoteSnapshot } from "~/connect/remotePlayer";

export * from "@/features/player/engine/playerEngine";

let merged: {
  local: PlayerState;
  remote: RemoteSnapshot;
  view: PlayerState;
} | null = null;

/** the computer's player, shaped like this phone's so every control can show it */
function remoteSnapshot(): PlayerState {
  const local = localEngine.getSnapshot();
  const { remote } = useConnectStore.getState();
  if (!remote) return local;
  if (merged?.local === local && merged.remote === remote) return merged.view;
  const { track, at: _at, ...state } = remote;
  const view: PlayerState = {
    ...local,
    ...state,
    currentTrack: track,
    playbackContext: null,
    playbackContextCover: null,
    error: null,
  };
  merged = { local, remote, view };
  return view;
}

const routes: RemoteRoutes = {
  ...remoteRoutes,
  getSnapshot: remoteSnapshot,
  snapshotQueue: () => [...remoteSnapshot().queue],
  // the equalizer lives in this phone's settings and is sent along
  setEqGains: (gains) => {
    localEngine.setEqGains(gains);
    sendRemoteEq(gains);
  },
  setIsEqEnabled: (enabled) => {
    localEngine.setIsEqEnabled(enabled);
    sendRemoteEq(enabled ? localEngine.getSnapshot().eqGains : FLAT_EQ);
  },
};

const subscribe: typeof localEngine.subscribe = (listener) => {
  const stopLocal = localEngine.subscribe(listener);
  const stopRemote = useConnectStore.subscribe((state, previous) => {
    if (state.remote !== previous.remote || state.target !== previous.target)
      listener();
  });
  return () => {
    stopLocal();
    stopRemote();
  };
};

/**
 * Every play button in the app talks to playerEngine. This one hands the call
 * to the computer while one is being controlled, and to the real engine
 * otherwise. The engine itself keeps calling its own methods and never notices.
 */
export const playerEngine: typeof localEngine = new Proxy(localEngine, {
  get(engine, name) {
    if (name === "subscribe") return subscribe;
    const route = routes[name as keyof RemoteRoutes];
    if (route && useConnectStore.getState().target) return route;
    const value = Reflect.get(engine, name, engine);
    return typeof value === "function" ? value.bind(engine) : value;
  },
});
