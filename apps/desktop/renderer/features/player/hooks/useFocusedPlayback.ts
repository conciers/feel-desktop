import { useEffect } from "react";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { usePlayerStore } from "../store/playerStore";
export function useFocusedPlayback() {
  const onlyFocused = usePersonalization((s) => s.onlyWhenFocused);
  const closeToTray = usePersonalization((s) => s.closeToTray);
  useEffect(() => {
    window.feelElectron?.setDesktopPreferences?.({ closeToTray });
  }, [closeToTray]);
  useEffect(() => {
    if (!onlyFocused) return;
    let resumeTrack: string | null = null;
    let focusedNow = document.hasFocus();
    const change = (focused: boolean) => {
      focusedNow = focused;
      const state = usePlayerStore.getState();
      if (!focused && state.status === "playing") {
        resumeTrack = state.currentTrack?.id || null;
        state.dispatch({ type: "PAUSE_REQUESTED" });
      } else if (focused && resumeTrack) {
        const expected = resumeTrack;
        resumeTrack = null;
        if (state.status === "paused" && state.currentTrack?.id === expected)
          state.dispatch({ type: "RESUME_REQUESTED" });
      }
    };
    const blur = () => change(false),
      focus = () => change(true);
    const subscription = usePlayerStore.subscribe((state, previous) => {
      if (
        !focusedNow &&
        state.status === "playing" &&
        previous.status !== "playing"
      )
        change(false);
    });
    const dispose = window.feelElectron?.onWindowFocusChange?.(change);
    if (!dispose) {
      window.addEventListener("blur", blur);
      window.addEventListener("focus", focus);
    }
    return () => {
      subscription();
      dispose?.();
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
    };
  }, [onlyFocused]);
}
