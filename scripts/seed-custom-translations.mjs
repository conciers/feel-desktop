import fs from "node:fs";
const path = "apps/desktop/renderer/languages/locales/en.json",
  en = JSON.parse(fs.readFileSync(path));
en.settings.custom = {
  title: "Custom",
  categories: "Background, cover, visualizer, cursor and slider",
  background: "Background",
  cover: "Cover",
  visualizer: "Visualizer",
  cursor: "Cursor",
  slider: "Slider",
  mode: "Mode",
  always: "Always",
  if_no_cover: "If no cover",
  library: "Library",
  presets: "Presets",
  import_file: "Add from computer",
  import_link: "Add from link",
  add: "Add",
  remove: "Remove from library",
  default: "Default",
  processing: "Processing your media…",
  rpc_preview: "Actual artwork sent to Discord",
  rpc_converting: "Converting and uploading artwork…",
  rpc_animated: "Animated GIF sent to Discord",
  rpc_static: "Static artwork sent to Discord",
  rpc_motion_hint:
    "This preview uses the same GIF URL as your activity. Discord’s motion settings can pause GIF playback.",
};
fs.writeFileSync(path, JSON.stringify(en, null, 2) + "\n");
