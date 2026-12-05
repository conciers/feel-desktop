import fs from "node:fs";
import { createHash } from "node:crypto";
const file = "apps/desktop/renderer/languages/locales/en.json";
const en = JSON.parse(fs.readFileSync(file, "utf8"));
const values = [
  "Account",
  "Interface",
  "Player",
  "Integrations",
  "System",
  "Profile",
  "Sign-in",
  "Devices",
  "Statistics",
  "Display name",
  "Username",
];
values.push(
  "Sync",
  "Text style",
  "Animation",
  "By lines",
  "By words",
  "Default",
  "Blur",
  "Cinematic",
  "Shift",
  "Normal",
  "Scale",
  "Fade",
  "3D Flip",
  "Bounce",
  "Wave",
  "Float",
  "Drift",
  "Zoom",
  "Nickname font",
  "Nickname effect",
  "none",
  "default",
  "soft glow",
  "gradient",
  "shimmer",
  "aurora",
  "silver",
  "sunset",
  "emboss",
);
en.home.all = "All";
en.home.filter_mixes = "Mixes";
en.home.filter_albums = "Albums";
en.home.quickPlay = "Quick play";
const tour = fs.readFileSync("apps/desktop/renderer/features/onboarding/WelcomeTour.tsx", "utf8");
values.push(
  ...[...tour.matchAll(/(?:title|text): "([^"]+)"/g)].map((x) => x[1]),
);
const settings = fs.readFileSync(
  "apps/desktop/renderer/features/settings/ui/tabs/PersonalizationControls.tsx",
  "utf8",
);
values.push(...[...settings.matchAll(/\["\w+", "([^"]+)"/g)].map((x) => x[1]));
for (const value of values)
  en.ui[createHash("sha1").update(value).digest("hex").slice(0, 12)] = value;
fs.writeFileSync(file, JSON.stringify(en, null, 2) + "\n");
