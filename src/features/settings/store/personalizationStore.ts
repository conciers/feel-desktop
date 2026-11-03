import { create } from "zustand";
import { persist } from "zustand/middleware";

export const personalizationDefaults = {
  playerRadius: 12,
  playerOpacity: 20,
  coverRound: false,
  lyricsSize: 32,
  lyricsView: "split",
  lyricsSync: "words",
  autoDownload: true,
  lyricsBlur: 4,
  lyricsTextStyle: "Blur",
  lyricsAnimation: "smooth",
  instrumental: false,
  bassBoost: false,
  bassBoostStrength: 0.5,
  onlyWhenFocused: false,
  closeToTray: false,
  sidebarPosition: "left",
  crossfade: false,
  crossfadeSeconds: 5,
  songArtwork: false,
  discordCustomArtwork: false,
  songArtworkPreview: "",
  idleSeconds: 1.5,
  fullscreenDim: 55,
  fullscreenMotion: true,
  glassEnabled: true,
  backgroundAnimations: false,
  customBackground: false,
  customVisualizer: false,
  customCursor: false,
  customSlider: false,
  customCursorImage: "",
  customSliderImage: "",
  customModes: {} as Record<string, "always" | "no-cover">,
  customSelected: {} as Record<string, string>,
  overlayLyrics: true,
  overlaySearch: true,
  hideIdleControls: true,
  overlayOpacity: 95,
  overlayRadius: 10,
  overlayFont: 13,
  overlayArtwork: true,
  overlayArtist: true,
  overlayLikes: true,
  overlayPrevious: true,
  overlayProgress: true,
  overlayAccent: "#ffffff",
};
export type Personalization = typeof personalizationDefaults;
export const usePersonalization = create<
  Personalization & {
    patch: (patch: Partial<Personalization>) => void;
    reset: () => void;
  }
>()(
  persist(
    (set) => ({
      ...personalizationDefaults,
      patch: (patch) => set(patch),
      reset: () => set(personalizationDefaults),
    }),
    {
      name: "feel_personalization_v1",
      version: 5,
      migrate: (saved) => ({
        ...personalizationDefaults,
        ...(saved as Personalization),
        instrumental: false,
        backgroundAnimations: false,
        glassEnabled: true,
        playerOpacity: 20,
        idleSeconds: 1.5,
        fullscreenMotion: true,
        fullscreenDim:
          (saved as Personalization)?.fullscreenDim === 85
            ? 55
            : ((saved as Personalization)?.fullscreenDim ?? 55),
      }),
    },
  ),
);

// The overlay runs in a separate renderer and shares this origin's storage.
if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key === "feel_personalization_v1")
      void usePersonalization.persist.rehydrate();
  });
