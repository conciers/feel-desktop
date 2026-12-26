import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import { useShownStore } from "../store/shownStore";

const STATE_INTERVAL_MS = 250;
export const AMBIENT_FADE_MS = 700;

const isPlaying = () => useShownStore.getState().status === "playing";

export function playbackState() {
  return {
    playing: isPlaying(),
    positionMs: useShownStore.getState().positionMs,
  };
}

export function startAmbientFeed(worker: Worker): () => void {
  let running = true;
  let pauseTimer: number | undefined;

  const setRunning = (next: boolean) => {
    window.clearTimeout(pauseTimer);
    if (next === running) return;
    if (next) {
      running = true;
      worker.postMessage({ type: "resume" });
      return;
    }
    pauseTimer = window.setTimeout(() => {
      running = false;
      worker.postMessage({ type: "pause" });
    }, AMBIENT_FADE_MS);
  };
  const sync = () => setRunning(isWindowVisible() && isPlaying());

  const sendState = () => {
    if (running) worker.postMessage({ type: "state", state: playbackState() });
  };

  if (!isWindowVisible() || !isPlaying()) {
    running = false;
    worker.postMessage({ type: "pause" });
  }
  const stateTimer = window.setInterval(sendState, STATE_INTERVAL_MS);
  const stopWatchingVisibility = onWindowVisibilityChange(sync);
  const stopWatchingPlayer = useShownStore.subscribe((state, previous) => {
    if (state.status !== previous.status) sync();
  });

  return () => {
    window.clearInterval(stateTimer);
    window.clearTimeout(pauseTimer);
    stopWatchingVisibility();
    stopWatchingPlayer();
  };
}
