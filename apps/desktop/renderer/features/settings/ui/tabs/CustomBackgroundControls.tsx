import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useRef, useState } from "react";
import { customMedia, useCustomMedia } from "@/shared/media/customMedia";
import { MEDIA_FILE_ACCEPT } from "@/shared/media/mediaFiles";
import { usePersonalization } from "../../store/personalizationStore";
export function CustomBackgroundControls() {
  const uiLabel = useUiLabel();

  const input = useRef<HTMLInputElement>(null),
    media = useCustomMedia("theme-background");
  const prefs = usePersonalization();
  const [message, setMessage] = useState("");
  return (
    <section
      id="settings-background"
      className="rounded-[20px] bg-white/[0.035] border border-white/[0.07] p-5 flex flex-col gap-5"
    >
      <div>
        <h3 className="m-0 text-xs uppercase tracking-widest text-text-secondary">
          <UiText id="64dd60fe1a04" />
        </h3>
        <p className="mt-2 mb-0 text-xs text-text-secondary">
          <UiText id="ac7d99529fae" />
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["none", "custom"] as const).map((mode) => {
          const selected =
            mode === "custom"
              ? prefs.customBackground
              : !prefs.customBackground;
          return (
            <button
              type="button"
              key={mode}
              aria-pressed={selected}
              onClick={() => {
                if (mode === "custom" && media && !prefs.customBackground)
                  prefs.patch({
                    customBackground: true,
                    backgroundAnimations: false,
                  });
                else if (mode === "custom") input.current?.click();
                else
                  prefs.patch({
                    customBackground: false,
                  });
              }}
              className={`group relative p-0 overflow-hidden rounded-2xl border text-left cursor-pointer transition-all duration-150 ${selected ? "border-text-primary/60 ring-1 ring-text-primary/15" : "border-white/10 hover:border-white/25"}`}
            >
              <span className="relative grid place-items-center h-28 w-full bg-bg-panel overflow-hidden">
                {selected && (
                  <span className="absolute z-10 top-3 right-3 text-[10px] grid place-items-center rounded-full bg-text-primary text-bg-primary w-4 h-4">
                    ✓
                  </span>
                )}
                {mode === "custom" && media ? (
                  media.type.startsWith("video/") ? (
                    <video
                      src={media.url}
                      muted
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={media.url}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )
                ) : mode === "none" ? (
                  <span className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/30" />
                ) : (
                  <span className="text-3xl text-text-secondary group-hover:text-text-primary transition-colors">
                    +
                  </span>
                )}
              </span>
              <span className="block px-4 py-3 text-xs font-medium text-text-primary bg-bg-panel/70">
                {mode === "none"
                  ? uiLabel("Default")
                  : media
                    ? prefs.customBackground
                      ? uiLabel("Change background")
                      : uiLabel("Use background")
                    : uiLabel("Choose background")}
              </span>
            </button>
          );
        })}
      </div>
      <input
        ref={input}
        type="file"
        accept={MEDIA_FILE_ACCEPT}
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 100 * 1024 * 1024) {
            setMessage("Choose a file under 100 MB.");
            return;
          }
          try {
            await customMedia("theme-background", file);
            prefs.patch({
              customBackground: true,
              backgroundAnimations: false,
            });
            window.dispatchEvent(new Event("feel:custom-media"));
            setMessage("Background saved on this device.");
          } catch {
            setMessage("Could not save that file. Storage may be full.");
          }
        }}
      />
      <div className="flex gap-3">
        {media && (
          <button
            type="button"
            className="rounded-xl bg-bg-panel text-text-primary border-0 px-4 py-2 cursor-pointer"
            onClick={async () => {
              await customMedia("theme-background", null);
              prefs.patch({ customBackground: false });
              window.dispatchEvent(new Event("feel:custom-media"));
            }}
          >
            <UiText id="e963907dac5c" />
          </button>
        )}
      </div>
      <p role="status" className="text-xs text-text-secondary m-0">
        {message}
      </p>
    </section>
  );
}
