import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { FlatRange } from "@/shared/ui/FlatRange";
import {
  usePersonalization,
  personalizationDefaults,
  type Personalization,
} from "../../store/personalizationStore";
import { SettingRow } from "../controls";
import { ToggleSwitch } from "@/shared/ui/ToggleSwitch";
import { CustomBackgroundControls } from "./CustomBackgroundControls";

export function PersonalizationControls({
  overlay = false,
  searchQuery,
}: {
  overlay?: boolean;
  searchQuery?: string;
}) {
  const uiLabel = useUiLabel();

  const prefs = usePersonalization();
  const sliders: [keyof Personalization, string, number, number, string][] =
    overlay
      ? [
          ["overlayOpacity", "Overlay opacity", 30, 100, "%"],
          ["overlayRadius", "Overlay corner radius", 0, 24, "px"],
          ["overlayFont", "Overlay title size", 10, 17, "px"],
        ]
      : [];
  const toggles: [keyof Personalization, string][] = overlay
    ? [
        ["overlayArtwork", "Show overlay artwork"],
        ["overlayArtist", "Show overlay artist"],
        ["overlayLikes", "Show overlay favorite button"],
        ["overlayPrevious", "Show overlay previous button"],
        ["overlayProgress", "Show overlay progress fill"],
        ["overlayLyrics", "Show overlay lyric bar"],
        ["overlaySearch", "Show overlay search"],
      ]
    : [
        ["coverRound", "Round player artwork"],
        ["hideIdleControls", "Hide fullscreen controls when inactive"],
        ["fullscreenMotion", "Animated fullscreen background"],
        ["backgroundAnimations", "Animated page backgrounds"],
      ];
  return (
    <div
      id={overlay ? "settings-overlay-style" : "settings-visual-effects"}
      className="flex flex-col gap-3"
    >
      {sliders.map(([key, title, min, max, unit]) => (
        <SettingRow
          key={key}
          title={title}
          searchQuery={searchQuery}
          control={
            <label className="flex items-center gap-3">
              <FlatRange
                aria-label={title}
                type="range"
                step={key === "idleSeconds" ? 0.5 : 1}
                min={min}
                max={max}
                value={prefs[key] as number}
                onChange={(e) => prefs.patch({ [key]: Number(e.target.value) })}
                className="w-28 accent-white"
              />
              <span className="text-xs text-text-secondary w-12 text-right">
                {String(prefs[key])}
                {unit}
              </span>
            </label>
          }
        />
      ))}
      <h3 className="text-sm mt-4 mb-1">
        {overlay
          ? uiLabel("Artwork, controls & lyrics")
          : uiLabel("Glass, motion & player")}
      </h3>
      {toggles.map(([key, title]) => (
        <SettingRow
          key={key}
          title={title}
          searchQuery={searchQuery}
          control={
            <ToggleSwitch
              ariaLabel={title}
              checked={
                key === "backgroundAnimations" && prefs.customBackground
                  ? false
                  : (prefs[key] as boolean)
              }
              disabled={
                key === "backgroundAnimations" && prefs.customBackground
              }
              onChange={(checked) => prefs.patch({ [key]: checked })}
            />
          }
        />
      ))}
      {overlay && (
        <SettingRow
          title={uiLabel("Overlay progress color")}
          searchQuery={searchQuery}
          control={
            <input
              aria-label={uiLabel("Overlay progress color")}
              type="color"
              value={prefs.overlayAccent}
              onChange={(e) => prefs.patch({ overlayAccent: e.target.value })}
            />
          }
        />
      )}
      {!overlay && <CustomBackgroundControls />}
      <button
        type="button"
        className="self-start rounded-lg border border-border-primary bg-bg-panel px-4 py-2 text-sm text-text-secondary cursor-pointer"
        onClick={() => {
          const keys = [
            ...sliders.map(([key]) => key),
            ...toggles.map(([key]) => key),
            ...(overlay ? ["overlayAccent" as const] : []),
          ];
          prefs.patch(
            Object.fromEntries(
              keys.map((key) => [key, personalizationDefaults[key]]),
            ),
          );
        }}
      >
        <UiText id="5cbb04b396ba" />
        {overlay ? uiLabel("overlay") : uiLabel("appearance")}
        <UiText id="2c8dc7620285" />
      </button>
    </div>
  );
}
