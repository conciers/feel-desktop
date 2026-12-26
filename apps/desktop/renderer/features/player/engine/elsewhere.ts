import { useSyncExternalStore } from "react";
import type { PlayerState } from "../store/playerStore";

/**
 * The music can play on another device while this app shows and controls it.
 * Everything on screen asks shownStore and playerEngine, which look here first.
 * What belongs to this computer only (rooms, statistics, commands from other
 * devices) uses usePlayerStore and thisDevicePlayer. See features/connect.
 */
export interface Elsewhere {
  /** null while this computer is in control, the same object until it changes */
  view: (local: PlayerState) => PlayerState | null;
  /** where the song is right now, exact enough for lyrics */
  positionMs: () => number;
  /** player engine methods that go to the other device in place of this one */
  routes: Readonly<Record<string, unknown>>;
}

let elsewhere: Elsewhere | null = null;
const listeners = new Set<() => void>();

export function installElsewhere(next: Elsewhere | null): void {
  elsewhere = next;
  elsewhereChanged();
}

export function elsewhereChanged(): void {
  for (const listener of [...listeners]) listener();
}

type Compare = (state: PlayerState, previous: PlayerState) => void;
interface Store {
  getState: () => PlayerState;
  subscribe: (listener: Compare) => () => void;
}

/** a player store that shows the other device while one is controlled */
export function shown<S extends Store>(store: S): S {
  const getState = () => {
    const local = store.getState();
    return elsewhere?.view(local) ?? local;
  };
  const subscribe = (listener: Compare) => {
    let state = getState();
    const check = () => {
      const next = getState();
      if (next === state) return;
      const previous = state;
      state = next;
      listener(next, previous);
    };
    const stop = store.subscribe(check);
    listeners.add(check);
    return () => {
      stop();
      listeners.delete(check);
    };
  };
  const use = (select: (state: PlayerState) => unknown = (state) => state) => {
    const get = () => select(getState());
    return useSyncExternalStore(subscribe, get, get);
  };
  return Object.assign(use, store, { getState, subscribe }) as unknown as S;
}

const isElsewhere = (local: PlayerState) => Boolean(elsewhere?.view(local));

/** the engine behind every button, its calls go to the device in control */
export function routed<
  E extends {
    getSnapshot: () => PlayerState;
    subscribe: (listener: any) => () => void;
  },
>(engine: E): E {
  const store = shown({
    getState: () => engine.getSnapshot(),
    subscribe: (listener: Compare) => engine.subscribe(listener),
  });
  return new Proxy(engine, {
    get(target, name) {
      if (name === "subscribe") return store.subscribe;
      if (name === "getSnapshot") return store.getState;
      const route = elsewhere?.routes[name as string];
      if (route && isElsewhere(target.getSnapshot())) return route;
      const value = Reflect.get(target, name, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** the parts of an audio element that lyrics follow */
export interface SongClock {
  currentTime: number;
  paused: boolean;
  seeking: boolean;
}

/** the other device's song as if it played here, null while it is this one's */
export function elsewhereClock(local: PlayerState): SongClock | null {
  const view = elsewhere?.view(local);
  if (!view) return null;
  return {
    currentTime: elsewhere!.positionMs() / 1000,
    paused: view.status !== "playing",
    seeking: false,
  };
}

const MEDIA_KEYS: Record<string, string> = {
  // Windows only knows this computer's player, so "play" can mean pause
  RESUME_REQUESTED: "togglePlayPause",
  PAUSE_REQUESTED: "togglePlayPause",
  SKIP_NEXT: "skipNext",
  SKIP_PREVIOUS: "skipPrevious",
};

/** media keys belong to what is on screen, true when they went elsewhere */
export function mediaKeyElsewhere(type: string, local: PlayerState): boolean {
  const route = elsewhere?.routes[MEDIA_KEYS[type] ?? ""];
  if (typeof route !== "function" || !isElsewhere(local)) return false;
  route();
  return true;
}
