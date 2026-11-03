import { useEffect, useSyncExternalStore } from "react";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { useEffectiveCoverGlow } from "../store/customizationStore";
import { usePersonalization } from "../store/personalizationStore";

export function useThemeCustomizationSync() {
  const coverGlow = useEffectiveCoverGlow();
  const { glassEnabled, backgroundAnimations, customBackground } =
    usePersonalization();
  const prefs = usePersonalization();
  const hasCover = useSyncExternalStore(
    (cb) => playerEngine.subscribe(cb),
    () => Boolean(playerEngine.getSnapshot().currentTrack?.coverUrl),
    () => false,
  );
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.customCursor =
      prefs.customCursor &&
      prefs.customCursorImage &&
      (prefs.customModes?.cursor !== "no-cover" || !hasCover)
        ? "on"
        : "off";
    root.dataset.customSlider =
      prefs.customSlider &&
      prefs.customSliderImage &&
      (prefs.customModes?.slider !== "no-cover" || !hasCover)
        ? "on"
        : "off";
    root.style.setProperty(
      "--feel-custom-cursor",
      `url("${prefs.customCursorImage}") 16 16`,
    );
    root.style.setProperty(
      "--feel-slider-image",
      `url("${prefs.customSliderImage}")`,
    );
  }, [
    prefs.customCursor,
    prefs.customSlider,
    prefs.customCursorImage,
    prefs.customSliderImage,
    prefs.customModes,
    hasCover,
  ]);
  useEffect(() => {
    document.documentElement.dataset.glass = glassEnabled ? "on" : "off";
    document.documentElement.dataset.pageMotion =
      backgroundAnimations && !customBackground ? "on" : "off";
  }, [glassEnabled, backgroundAnimations, customBackground]);

  useEffect(() => {
    document.documentElement.dataset.coverGlow = coverGlow ? "on" : "off";
  }, [coverGlow]);
}
