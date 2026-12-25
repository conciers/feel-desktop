import { usePlayerStore } from "@/features/player/store/playerStore";
import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { mergeCuts, shareCuts, subscribeCuts } from "@/features/cuts/cutStore";
import { isLocalTrackId } from "@/shared/media/local";
import { usePinnedTrack } from "@/features/profile/pinnedTrack";
import { useSearchHistoryStore } from "@/features/search/store/searchHistoryStore";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import { useYoutubePreferences } from "@/shared/youtube";
import { getStoredLocale, storeLocale, type Locale } from "@/languages/locale";

/**
 * Settings that belong to the person and not to the device. The newest change
 * wins, group by group. Sizes and layouts are left out: a phone and a computer
 * need their own.
 */
interface Group {
  read: (owner: string) => unknown;
  /** true when this device knows something newer than what it just took over */
  apply: (value: any, owner: string) => unknown;
  subscribe: (listener: () => void) => void;
  /** makes a value smaller that does not fit */
  shorten?: (value: any) => any;
}

export interface SettingNote {
  at: number;
  value: unknown;
}

function pick<T extends object, K extends keyof T>(
  from: T,
  keys: readonly K[],
) {
  return Object.fromEntries(keys.map((key) => [key, from[key]])) as Pick<T, K>;
}

const LYRICS = [
  "lyricsSync",
  "lyricsAnimation",
  "lyricsTextStyle",
  "lyricsBlur",
  "instrumental",
  "bassBoost",
  "bassBoostStrength",
] as const;
const YOUTUBE = ["accountPlayback", "promptSignIn", "syncLibrary"] as const;

/** a file on this device has no meaning on another one */
const isShared = (trackId: string) => !isLocalTrackId(trackId);

const groups: Record<string, Group> = {
  colors: {
    read: () => ({
      theme: localStorage.getItem("theme"),
      accent: usePlayerStore.getState().accentVariant,
    }),
    apply: ({ theme, accent }) => {
      if (theme && theme !== localStorage.getItem("theme")) {
        localStorage.setItem("theme", theme);
        // what next-themes hears from other windows
        window.dispatchEvent(
          new StorageEvent("storage", { key: "theme", newValue: theme }),
        );
      }
      if (accent) usePlayerStore.setState({ accentVariant: accent });
    },
    subscribe: (listener) =>
      usePlayerStore.subscribe(
        (next, before) =>
          next.accentVariant !== before.accentVariant && listener(),
      ),
  },
  language: {
    read: () => getStoredLocale(),
    apply: (locale: Locale) => {
      storeLocale(locale);
      window.dispatchEvent(new Event("feel:locale"));
    },
    subscribe: () => {},
  },
  sound: {
    read: () => {
      const { isEqEnabled, eqGains, eqCustomPresets } =
        usePlayerStore.getState();
      return { isEqEnabled, eqGains, eqCustomPresets };
    },
    apply: ({ isEqEnabled, eqGains, eqCustomPresets }) => {
      usePlayerStore.getState().setEqCustomPresets(eqCustomPresets);
      thisDevicePlayer.setEqGains(eqGains);
      thisDevicePlayer.setIsEqEnabled(isEqEnabled);
    },
    subscribe: (listener) =>
      usePlayerStore.subscribe(
        (next, before) =>
          (next.eqGains !== before.eqGains ||
            next.isEqEnabled !== before.isEqEnabled ||
            next.eqCustomPresets !== before.eqCustomPresets) &&
          listener(),
      ),
  },
  lyrics: {
    read: () => pick(usePersonalization.getState(), LYRICS),
    apply: (value) => usePersonalization.getState().patch(pick(value, LYRICS)),
    subscribe: (listener) => usePersonalization.subscribe(listener),
  },
  youtube: {
    read: () => pick(useYoutubePreferences.getState(), YOUTUBE),
    apply: (value) => useYoutubePreferences.setState(pick(value, YOUTUBE)),
    subscribe: (listener) => useYoutubePreferences.subscribe(listener),
  },
  pin: {
    read: (owner) => usePinnedTrack.getState().tracks[owner] ?? null,
    apply: (track, owner) => usePinnedTrack.getState().pin(owner, track),
    subscribe: (listener) => usePinnedTrack.subscribe(listener),
  },
  searches: {
    read: () => useSearchHistoryStore.getState().items,
    apply: (items) => useSearchHistoryStore.setState({ items }),
    subscribe: (listener) => useSearchHistoryStore.subscribe(listener),
    shorten: (items: unknown[]) => items.slice(0, -1),
  },
  cuts: {
    read: () => shareCuts(isShared),
    apply: (songs: string[]) => mergeCuts(songs, isShared),
    subscribe: subscribeCuts,
    shorten: (songs: string[]) => songs.slice(0, -1),
  },
};

type Known = Record<string, { at: number; value: string }>;

const storageKey = (owner: string) => `feel_shared_settings_${owner}`;

function known(owner: string): Known {
  try {
    return JSON.parse(localStorage.getItem(storageKey(owner)) ?? "{}");
  } catch {
    return {};
  }
}

function remember(owner: string, next: Known): void {
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(next));
  } catch {
    // full: it is compared again after the next start
  }
}

/** notes the time of everything that was changed here since the last look */
function look(owner: string, stamp: () => number): Known {
  const now = known(owner);
  let changed = false;
  for (const [name, group] of Object.entries(groups)) {
    const value = JSON.stringify(group.read(owner) ?? null);
    if (now[name]?.value === value) continue;
    // the first look only takes stock, nobody chose anything yet
    now[name] = { at: now[name] ? stamp() : 0, value };
    changed = true;
  }
  if (changed) remember(owner, now);
  return now;
}

export const sharedSettings = {
  describe(
    owner: string,
    stamp: () => number,
    mostChars: number,
  ): (SettingNote & { name: string })[] {
    return Object.entries(look(owner, stamp)).flatMap(([name, own]) => {
      if (!own.at || !groups[name]) return [];
      let value = JSON.parse(own.value);
      const { shorten } = groups[name];
      while (
        shorten &&
        value.length &&
        JSON.stringify(value).length > mostChars
      )
        value = shorten(value);
      return [{ name, at: own.at, value }];
    });
  },

  receive(
    owner: string,
    name: string,
    note: SettingNote,
    stamp: () => number,
  ): void {
    const group = groups[name];
    if (!group || typeof note?.at !== "number") return;
    const own = look(owner, stamp);
    if (note.at <= (own[name]?.at ?? 0)) return;
    let { at } = note;
    try {
      if (group.apply(note.value, owner) === true) at = stamp();
    } catch (error) {
      console.error(`[sync] could not take over ${name}:`, error);
    }
    const value = JSON.stringify(group.read(owner) ?? null);
    remember(owner, { ...own, [name]: { at, value } });
  },

  onChange(listener: () => void): void {
    for (const group of Object.values(groups)) group.subscribe(listener);
  },
};
