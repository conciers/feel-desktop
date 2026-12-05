import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useTheme } from "next-themes";
import { customMedia } from "@/shared/media/customMedia";
import { CUSTOM_SLOTS } from "../../store/customLibrary";
import {
  usePersonalization,
  personalizationDefaults,
  type Personalization,
} from "../../store/personalizationStore";
type Theme = { id: string; name: string; mode: string; prefs: Personalization };
const useThemes = create<{
  themes: Theme[];
  put: (theme: Theme) => void;
  remove: (id: string) => void;
}>()(
  persist(
    (set) => ({
      themes: [],
      put: (theme) => set((s) => ({ themes: [...s.themes, theme].slice(-10) })),
      remove: (id) =>
        set((s) => ({ themes: s.themes.filter((t) => t.id !== id) })),
    }),
    { name: "feel_custom_themes_v1" },
  ),
);
export function ThemePresets() {
  const uiLabel = useUiLabel();

  const { theme, setTheme } = useTheme(),
    { themes, put, remove } = useThemes(),
    prefs = usePersonalization();
  const [name, setName] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (themes.length >= 10)
        throw new Error("Remove a saved theme before adding another.");
      const id = crypto.randomUUID();
      const file = await customMedia("theme-background");
      if (file) await customMedia(`theme:${id}`, file);
      for (const [slot, key] of Object.entries(CUSTOM_SLOTS)) {
        const media = await customMedia(key);
        if (media) await customMedia(`theme:${id}:${slot}`, media);
      }
      const saved = Object.fromEntries(
        Object.keys(personalizationDefaults).map((key) => [
          key,
          prefs[key as keyof Personalization],
        ]),
      ) as Personalization;
      put({
        id,
        name: name.trim().slice(0, 40),
        mode: theme || "dark",
        prefs: saved,
      });
      setName("");
      setMessage("Theme saved on this device.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save theme.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-2xl border border-border-primary p-5 flex flex-col gap-3">
      <h3 className="m-0 font-semibold">
        <UiText id="12ac7599315b" />
      </h3>
      <p className="m-0 text-sm text-text-secondary">
        <UiText id="8743e9a0c963" />
      </p>
      <div className="flex gap-2">
        <input
          aria-label={uiLabel("New theme name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={uiLabel("Theme name")}
          maxLength={40}
          className="flex-1 min-w-0 rounded-lg bg-bg-panel text-text-primary px-3 py-2 border border-border-primary"
        />
        <button
          type="button"
          disabled={busy || !name.trim()}
          onClick={() => void save()}
          className="rounded-lg bg-text-primary text-bg-primary px-3 py-2 border-0 cursor-pointer disabled:opacity-40"
        >
          <UiText id="56125898da64" />
        </button>
      </div>
      {themes.map((saved) => (
        <div
          key={saved.id}
          className="flex items-center gap-3 rounded-xl bg-bg-panel p-3"
        >
          <span className="flex-1 truncate text-sm">{saved.name}</span>
          <button
            type="button"
            disabled={busy}
            className="border-0 bg-transparent text-text-primary text-sm cursor-pointer"
            onClick={async () => {
              setBusy(true);
              try {
                const file = await customMedia(`theme:${saved.id}`);
                await customMedia("theme-background", file || null);
                for (const [slot, key] of Object.entries(CUSTOM_SLOTS)) {
                  const media = await customMedia(`theme:${saved.id}:${slot}`);
                  if (media || slot !== "background")
                    await customMedia(key, media || null);
                }
                prefs.patch({ ...personalizationDefaults, ...saved.prefs });
                setTheme(saved.mode);
                window.dispatchEvent(new Event("feel:custom-media"));
                setMessage(`${saved.name} applied.`);
              } catch {
                setMessage("Could not apply theme.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <UiText id="cfea419c3b4e" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${saved.name}`}
            className="border-0 bg-transparent text-text-secondary cursor-pointer"
            onClick={async () => {
              try {
                await customMedia(`theme:${saved.id}`, null);
                for (const slot of Object.keys(CUSTOM_SLOTS))
                  await customMedia(`theme:${saved.id}:${slot}`, null);
                remove(saved.id);
              } catch {
                setMessage("Could not delete theme.");
              }
            }}
          >
            ×
          </button>
        </div>
      ))}
      <p role="status" className="text-xs text-text-secondary m-0">
        {message}
      </p>
    </section>
  );
}
