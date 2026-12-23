import { useOverlaySettingsStore } from "@/features/overlay";
import {
  usePersonalization,
  type Personalization,
} from "@/features/settings/store/personalizationStore";
import { SettingRow, SettingSection } from "@/features/settings/ui/controls";
import { useTranslation } from "@/languages";
import { useUiLabel } from "@/languages/UiText";
import { ToggleSwitch } from "@/shared/ui";
import { FlatRange } from "@/shared/ui/FlatRange";

const PARTS: [keyof Personalization, string][] = [
  ["overlayArtwork", "Show overlay artwork"],
  ["overlayArtist", "Show overlay artist"],
  ["overlayProgress", "Show overlay progress fill"],
  ["overlayLyrics", "Show overlay lyric bar"],
];

/** the desktop overlay is a floating window here, android places and moves it */
export function OverlayTab({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const prefs = usePersonalization();
  const enabled = useOverlaySettingsStore(
    (state) => state.enabled && state.autoShowOnMinimize,
  );

  return (
    <SettingSection>
      <SettingRow
        title={t("settings.overlay.enabled.title")}
        description={uiLabel(
          "Keeps a small player above your other apps when you leave Feel while music plays.",
        )}
        explained
        titleKey="settings.overlay.enabled.title"
        descKey="settings.overlay.enabled.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch
            ariaLabel={t("settings.overlay.enabled.title")}
            checked={enabled}
            onChange={(checked) => {
              const overlay = useOverlaySettingsStore.getState();
              overlay.setEnabled(checked);
              overlay.setAutoShowOnMinimize(checked);
            }}
          />
        }
      />
      <div
        inert={!enabled}
        className={`flex flex-col gap-[8px] transition-opacity duration-200 ${enabled ? "" : "opacity-40"}`}
      >
        {PARTS.map(([key, title]) => (
          <SettingRow
            key={key}
            title={title}
            searchQuery={searchQuery}
            control={
              <ToggleSwitch
                ariaLabel={uiLabel(title)}
                checked={prefs[key] as boolean}
                onChange={(checked) => prefs.patch({ [key]: checked })}
              />
            }
          />
        ))}
        <SettingRow
          title="Overlay title size"
          searchQuery={searchQuery}
          control={
            <FlatRange
              aria-label={uiLabel("Overlay title size")}
              type="range"
              min={10}
              max={17}
              step={1}
              value={prefs.overlayFont}
              onChange={(event) =>
                prefs.patch({ overlayFont: Number(event.target.value) })
              }
              className="w-[150px]"
            />
          }
        />
        <SettingRow
          title="Overlay progress color"
          searchQuery={searchQuery}
          control={
            <input
              aria-label={uiLabel("Overlay progress color")}
              type="color"
              value={prefs.overlayAccent}
              onChange={(event) =>
                prefs.patch({ overlayAccent: event.target.value })
              }
            />
          }
        />
      </div>
    </SettingSection>
  );
}
