import { useTheme } from "next-themes";
import { usePageBackdropStore } from "@/shared/lib";
import { usePersonalization } from "./personalizationStore";

function getIsDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark") return true;
  if (attr === "light") return false;
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {}
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false;
}

export function useIsDarkTheme(): boolean {
  const { resolvedTheme } = useTheme();
  return resolvedTheme ? resolvedTheme === "dark" : getIsDarkTheme();
}

export function useEffectiveCoverGlow(): boolean {
  return useIsDarkTheme();
}

export function useHasPageBackdrop(): boolean {
  const coverGlow = useEffectiveCoverGlow();
  const hasCover = usePageBackdropStore((s) => Boolean(s.coverUrl));
  const custom = usePersonalization((s) => s.customBackground);
  return custom || (coverGlow && hasCover);
}

export function useClassicSurfaces(): boolean {
  const custom = usePersonalization((s) => s.customBackground);
  return !useEffectiveCoverGlow() && !custom;
}
