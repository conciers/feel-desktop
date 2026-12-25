import { useSyncExternalStore } from "react";

const LEAVES_AFTER_MS = 200;

let open = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function openCuts(next = true): void {
  if (open === next) return;
  open = next;
  listeners.forEach((listener) => listener());
}

let editors = 0;
/** for as long as an editor is on screen, without one there is nothing open */
export function keepCutsOpen(): () => void {
  editors++;
  return () => {
    editors--;
    // the next song, or the turned screen, brings its own right away
    setTimeout(() => editors || openCuts(false), LEAVES_AFTER_MS);
  };
}

export const useCutsOpen = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
