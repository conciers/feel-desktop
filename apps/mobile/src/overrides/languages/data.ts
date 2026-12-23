import { translations as shared } from "@/languages/data";

type Tree = { [key: string]: string | Tree };

const merge = (base: Tree, patch: Tree): Tree => {
  const out = { ...base };
  for (const [key, value] of Object.entries(patch))
    out[key] =
      typeof value === "string"
        ? value
        : merge((base[key] as Tree) ?? {}, value);
  return out;
};

// english copy that talks about a mouse, a window or a computer
const PHONE_ENGLISH: Tree = {
  library: {
    local: {
      subtitle:
        "Your own audio files. They stay on this phone and never go to YouTube or Feel servers.",
      empty_subtitle:
        "Add MP3, FLAC, M4A, OGG, OPUS or WAV files from this phone.",
    },
  },
  settings: {
    track_double_click: { title: "Double-tap on track" },
    storage: {
      clearing_subtitle:
        "Please keep Feel open while it is cleaning your cache.",
    },
    shortcuts: {
      description: "Keys for a keyboard connected to this phone.",
      main_app_desc: "Active while Feel is open.",
    },
    overlay: {
      description: "The small player that floats above your other apps.",
    },
    about: {
      tagline: "Modern music streaming player with syllable-synced lyrics",
    },
    custom: { import_file: "Add from this phone" },
  },
  connectivity: { check_main: "App checks" },
  ui: {
    b176b13dd029: "Downloaded on this phone",
    "0038ec0590af": "Tap your photo to choose one from this phone.",
    "7c7a81c077cf": "Toggle slowed or sped up playback; hold for effects",
  },
};

export const translations: typeof shared = {
  ...shared,
  en: merge(shared.en as Tree, PHONE_ENGLISH),
};
