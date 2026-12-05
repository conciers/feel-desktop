import { create } from "zustand";
import { persist } from "zustand/middleware";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { useAuthStore } from "@/features/auth/store/authStore";

type Entry = {
  title: string;
  artist: string;
  seconds: number;
  listens: number;
  coverUrl?: string;
  artistId?: string;
};
export const useListeningStats = create<{
  accounts: Record<string, Record<string, Entry>>;
  record: (
    account: string,
    id: string,
    title: string,
    artist: string,
    seconds: number,
    newListen: boolean,
    coverUrl?: string,
    artistId?: string,
  ) => void;
}>()(
  persist(
    (set) => ({
      accounts: {},
      record: (account, id, title, artist, seconds, newListen, coverUrl, artistId) =>
        set((state) => {
          const tracks = state.accounts[account] ?? {};
          const old = tracks[id] ?? { title, artist, seconds: 0, listens: 0 };
          return {
            accounts: {
              ...state.accounts,
              [account]: {
                ...tracks,
                [id]: {
                  title,
                  artist,
                  coverUrl: coverUrl || old.coverUrl,
                  artistId: artistId || old.artistId,
                  seconds: old.seconds + seconds,
                  listens: old.listens + (newListen ? 1 : 0),
                },
              },
            },
          };
        }),
    }),
    { name: "feel_listening_statistics_v1" },
  ),
);

export function startListeningStats() {
  let previous = usePlayerStore.getState();
  let lastTime = performance.now();
  let previousAccount = useAuthStore.getState().user?.id;
  let sessionTrack = "";
  let sessionAccount = "";
  let sessionSeconds = 0;
  let counted = false;
  const timer = setInterval(() => {
    const now = performance.now();
    const state = usePlayerStore.getState();
    const account = useAuthStore.getState().user?.id;
    const track = state.currentTrack;
    if (track?.id !== sessionTrack || account !== sessionAccount) {
      sessionTrack = track?.id ?? "";
      sessionAccount = account ?? "";
      sessionSeconds = 0;
      counted = false;
    }
    const elapsed = (now - lastTime) / 1000;
    if (
      account &&
      previousAccount === account &&
      track &&
      state.status === "playing" &&
      previous.status === "playing" &&
      previous.currentTrack?.id === track.id &&
      elapsed <= 15
    ) {
      sessionSeconds += elapsed;
      const newListen = !counted && sessionSeconds >= 30;
      useListeningStats
        .getState()
        .record(
          account,
          track.id,
          track.title,
          track.artists ?? "Unknown artist",
          elapsed,
          newListen,
          track.coverUrl,
          track.artistId,
        );
      if (newListen) counted = true;
    }
    previousAccount = account;
    previous = state;
    lastTime = now;
  }, 5000);
  return () => clearInterval(timer);
}
