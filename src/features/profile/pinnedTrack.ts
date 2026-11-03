import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "@/shared/types";
export const usePinnedTrack = create(
  persist<{
    tracks: Record<string, Track>;
    pin: (owner: string, track: Track | null) => void;
  }>(
    (set) => ({
      tracks: {},
      pin: (owner, track) =>
        set((state) => {
          const tracks = { ...state.tracks };
          if (track) tracks[owner] = track;
          else delete tracks[owner];
          return { tracks };
        }),
    }),
    { name: "feel-profile-pins" },
  ),
);
