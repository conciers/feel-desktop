import { useEffect } from "react";
import { useEffectiveCoverGlow } from "../store/customizationStore";
import { usePersonalization } from "../store/personalizationStore";

export function useThemeCustomizationSync() {
  const coverGlow = useEffectiveCoverGlow();
  const { glassEnabled, backgroundAnimations, customBackground } =
    usePersonalization();
  useEffect(() => {
    document.documentElement.dataset.glass = glassEnabled ? "on" : "off";
    document.documentElement.dataset.pageMotion =
      backgroundAnimations && !customBackground ? "on" : "off";
  }, [glassEnabled, backgroundAnimations, customBackground]);

  useEffect(() => {
    document.documentElement.dataset.coverGlow = coverGlow ? "on" : "off";
  }, [coverGlow]);
}
