import { useState } from "react";
import { useUiLabel } from "@/languages/UiText";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  ProfileName,
  PROFILE_FONTS,
  PROFILE_EFFECTS,
  normalizeNameEffect,
  storedNameEffect,
} from "@/shared/ui/ProfileName";
export function ProfileDecorations() {
  const uiLabel = useUiLabel();
  const user = useAuthStore((s) => s.user),
    update = useAuthStore((s) => s.updateProfile);
  const [message, setMessage] = useState(""),
    [saving, setSaving] = useState(false);
  const style = user?.profileStyle || {};
  async function patch(value: typeof style) {
    setSaving(true);
    try {
      await update({ profileStyle: { ...style, ...value } });
      setMessage("");
    } catch {
      setMessage("Could not save profile style. Try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div id="settings-profile-style" className="space-y-6">
      {(
        [
          ["Nickname font", "nameFont", PROFILE_FONTS],
          ["Nickname effect", "nameEffect", PROFILE_EFFECTS],
        ] as const
      ).map(([title, key, options]) => (
        <fieldset key={key} className="border-0 p-0 m-0">
          <legend className="text-sm font-semibold mb-3">
            {uiLabel(title)}
          </legend>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {options.map((option) => (
              <button
                type="button"
                disabled={saving}
                aria-pressed={
                  (key === "nameEffect"
                    ? normalizeNameEffect(style.nameEffect)
                    : style[key] || "default") === option
                }
                key={option}
                onClick={() =>
                  void patch({
                    [key]:
                      key === "nameEffect" ? storedNameEffect(option) : option,
                  })
                }
                className="feel-profile-choice rounded-2xl border border-border-primary bg-bg-panel p-3 cursor-pointer text-text-primary transition-all hover:-translate-y-0.5 hover:bg-bg-surface disabled:opacity-50"
              >
                <span className="block text-xl mb-2">
                  <ProfileName
                    user={{
                      id: "preview",
                      displayName: "Aa",
                      profileStyle: {
                        ...style,
                        nameFont: key === "nameFont" ? option : "default",
                        nameEffect: key === "nameEffect" ? option : "none",
                      },
                    }}
                  />
                </span>
                <span className="text-xs capitalize">
                  {uiLabel(option.replaceAll("-", " "))}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <p role="status" className="text-xs text-text-secondary">
        {message}
      </p>
    </div>
  );
}
