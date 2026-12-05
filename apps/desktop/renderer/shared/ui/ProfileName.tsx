import { useUiLabel } from "@/languages/UiText";
import "@fontsource/caveat/latin-400.css";
import "@fontsource/rubik-spray-paint/latin-400.css";
import "@fontsource/rubik-beastly/latin-400.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/monoton/latin-400.css";
import "@fontsource/pacifico/latin-400.css";
import "@fontsource/orbitron/latin-400.css";
import "@fontsource/amatic-sc/latin-400.css";
import "@fontsource/lobster/latin-400.css";
import type { PublicUser } from "@/shared/contracts/auth";
export const PROFILE_FONTS = [
  "default",
  "caveat",
  "spray",
  "beastly",
  "pixel",
  "retro",
  "russo",
  "monoton",
  "pacifico",
  "orbitron",
  "amatic",
  "lobster",
] as const;
export const PROFILE_EFFECTS = [
  "none",
  "soft-glow",
  "gradient",
  "shimmer",
  "aurora",
  "silver",
  "sunset",
  "emboss",
] as const;
export function normalizeNameEffect(effect?: string) {
  const legacy: Record<string, string> = {
    animated: "shimmer",
    neon: "soft-glow",
    cartoon: "sunset",
    highlight: "emboss",
    "3d": "silver",
    retro: "aurora",
  };
  const value = legacy[effect || ""] || effect || "none";
  return (PROFILE_EFFECTS as readonly string[]).includes(value)
    ? value
    : "none";
}
// Preserve the server's existing effect identifiers while upgrading their look.
export function storedNameEffect(effect: string) {
  const storage: Record<string, string> = {
    "soft-glow": "neon",
    aurora: "retro",
    silver: "3d",
    sunset: "cartoon",
    emboss: "highlight",
  };
  return storage[effect] || effect;
}
const families: Record<string, string> = {
  caveat: "Caveat",
  spray: "Rubik Spray Paint",
  beastly: "Rubik Beastly",
  pixel: "Press Start 2P",
  retro: "VT323",
  russo: "Russo One",
  monoton: "Monoton",
  pacifico: "Pacifico",
  orbitron: "Orbitron",
  amatic: "Amatic SC",
  lobster: "Lobster",
};
export function ProfileName({ user }: { user: PublicUser | null | undefined }) {
  const uiLabel = useUiLabel();

  const style = user?.profileStyle;
  const effect = normalizeNameEffect(style?.nameEffect);
  return (
    <span
      className={`feel-name-effect feel-name-${effect}`}
      style={
        {
          fontFamily: families[style?.nameFont || ""]
            ? `"${families[style!.nameFont!]}", sans-serif`
            : undefined,
          "--name-accent": style?.accent || "#b7a6ff",
        } as React.CSSProperties
      }
    >
      {user?.displayName || user?.username || uiLabel("music lover")}
    </span>
  );
}
