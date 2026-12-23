import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { FlatRange } from "@/shared/ui/FlatRange";
import { useState, useEffect } from "react";
import { useTranslation } from "@/languages";
import { usePlayerStore } from "@/features/player";
import { ToggleSwitch } from "@/shared/ui";
import { SettingRow, SettingSection, SegmentedControl } from "../controls";
import { usePersonalization } from "../../store/personalizationStore";
import { AnimatePresence, motion } from "framer-motion";

export function PlaybackTab({ searchQuery }: { searchQuery?: string }) {
  const uiLabel = useUiLabel();

  const prefs = usePersonalization();
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const autoplaySimilar = usePlayerStore((state) => state.autoplaySimilar);
  const setAutoplaySimilar = usePlayerStore(
    (state) => state.setAutoplaySimilar,
  );
  const trackDoubleClickBehavior = usePlayerStore(
    (state) => state.trackDoubleClickBehavior,
  );
  const setTrackDoubleClickBehavior = usePlayerStore(
    (state) => state.setTrackDoubleClickBehavior,
  );
  const defaultPlaybackContext = usePlayerStore(
    (state) => state.defaultPlaybackContext,
  );
  const setDefaultPlaybackContext = usePlayerStore(
    (state) => state.setDefaultPlaybackContext,
  );
  const pauseOnDeviceChange = usePlayerStore(
    (state) => state.pauseOnDeviceChange,
  );
  const setPauseOnDeviceChange = usePlayerStore(
    (state) => state.setPauseOnDeviceChange,
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <SettingSection>
      <SettingRow
        title={uiLabel("Auto-download")}
        description="Save songs you play to Downloads for offline listening on this device. Uses disk space and your internet connection."
        control={
          <ToggleSwitch
            ariaLabel="Auto-download"
            checked={prefs.autoDownload}
            onChange={(autoDownload) => prefs.patch({ autoDownload })}
          />
        }
      />
      <SettingRow
        title={uiLabel("Only when focused")}
        description="Pause when you leave Feel. Resume when you return, if Feel paused the song for you."
        control={
          <ToggleSwitch
            ariaLabel="Only when focused"
            checked={prefs.onlyWhenFocused}
            onChange={(onlyWhenFocused) => prefs.patch({ onlyWhenFocused })}
          />
        }
      />
      <SettingRow
        title={uiLabel("Minimize to tray on close")}
        description="Keep Feel in the tray when you close its window. Quit from the tray menu."
        control={
          <ToggleSwitch
            ariaLabel="Minimize to tray on close"
            checked={prefs.closeToTray}
            onChange={(closeToTray) => prefs.patch({ closeToTray })}
          />
        }
      />
      <SettingRow
        title={uiLabel("Crossfade")}
        description="Overlap the end of a song with the next song in your queue."
        control={
          <ToggleSwitch
            ariaLabel="Crossfade"
            checked={prefs.crossfade}
            onChange={(crossfade) => prefs.patch({ crossfade })}
          />
        }
      />
      <AnimatePresence initial={false}>
        {prefs.crossfade && (
          <motion.label
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="feel-slider-row overflow-hidden flex items-center gap-4 px-4 py-3 rounded-[12px] bg-black/[0.04] dark:bg-white/[0.08] text-sm"
          >
            <UiText id="a80517cbae51" />{" "}
            <FlatRange
              aria-label={uiLabel("Crossfade duration")}
              className="flex-1"
              type="range"
              min="1"
              max="12"
              step="1"
              value={prefs.crossfadeSeconds}
              onChange={(e) =>
                prefs.patch({ crossfadeSeconds: Number(e.target.value) })
              }
            />
            <output className="tabular-nums w-10">
              {prefs.crossfadeSeconds}s
            </output>
          </motion.label>
        )}
      </AnimatePresence>
      <SettingRow
        title={t("settings.autoplay_similar.title")}
        description={t("settings.autoplay_similar.description")}
        titleKey="settings.autoplay_similar.title"
        descKey="settings.autoplay_similar.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch
            checked={autoplaySimilar}
            onChange={setAutoplaySimilar}
          />
        }
      />

      <SettingRow
        title={t("settings.track_double_click.title")}
        description={t("settings.track_double_click.description")}
        titleKey="settings.track_double_click.title"
        descKey="settings.track_double_click.description"
        searchQuery={searchQuery}
        control={
          mounted ? (
            <SegmentedControl
              ariaLabel={t("settings.track_double_click.title")}
              value={trackDoubleClickBehavior}
              onChange={setTrackDoubleClickBehavior}
              options={[
                {
                  value: "play",
                  label: t("settings.track_double_click.play"),
                },
                {
                  value: "queue",
                  label: t("settings.track_double_click.queue"),
                },
              ]}
            />
          ) : (
            <span />
          )
        }
      />

      <SettingRow
        title={t("settings.default_playback_context.title")}
        description={t("settings.default_playback_context.description")}
        explained
        titleKey="settings.default_playback_context.title"
        descKey="settings.default_playback_context.description"
        searchQuery={searchQuery}
        control={
          mounted ? (
            <SegmentedControl
              ariaLabel={t("settings.default_playback_context.title")}
              value={defaultPlaybackContext}
              onChange={setDefaultPlaybackContext}
              options={[
                {
                  value: "resume",
                  label: t("settings.default_playback_context.resume"),
                },
                {
                  value: "empty",
                  label: t("settings.default_playback_context.empty"),
                },
              ]}
            />
          ) : (
            <span />
          )
        }
      />

      <SettingRow
        title={t("settings.audio.pause_on_device_change.title")}
        description={t("settings.audio.pause_on_device_change.description")}
        titleKey="settings.audio.pause_on_device_change.title"
        descKey="settings.audio.pause_on_device_change.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch
            checked={pauseOnDeviceChange}
            onChange={setPauseOnDeviceChange}
          />
        }
      />
    </SettingSection>
  );
}
