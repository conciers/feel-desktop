import { useCallback, useEffect, useMemo, useRef } from "react";
import type { LyricsClock } from "@/features/player/ui/BraccatoLyricsView";
import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import {
  useIsTrackLiked,
  useLikeTrack,
  useUnlikeTrack,
} from "@/features/library/hooks";
import { isLocalTrackId } from "@/shared/media/local";
import { positionAt } from "./remotePlayer";
import { useConnectStore } from "./connectStore";

/** the song on screen, wherever it plays */
export const useCurrentTrack = () => usePlayerState().currentTrack;

/** drives synced lyrics from the computer's position, undefined = local audio */
export function useRemoteClock(): LyricsClock | undefined {
  const status = useConnectStore((state) =>
    state.target ? state.remote?.status : undefined,
  );
  return useMemo(
    () =>
      status && {
        status,
        positionMs: () => {
          const { remote } = useConnectStore.getState();
          return remote ? positionAt(remote, performance.now()) : 0;
        },
      },
    [status],
  );
}

/** loads the lyrics of the computer's song and returns to this phone's after */
export function useRemoteLyrics(): void {
  const track = useConnectStore((state) =>
    state.target ? state.remote?.track : null,
  );
  const latest = useRef(track);
  latest.current = track;
  const trackId = track?.id;
  useEffect(() => {
    if (!trackId || !latest.current) return;
    thisDevicePlayer.showLyricsFor(latest.current);
    return () => thisDevicePlayer.showLyricsFor(null);
  }, [trackId]);
}

export function useLike(trackId: string | undefined) {
  const liked = Boolean(useIsTrackLiked(trackId));
  const like = useLikeTrack();
  const unlike = useUnlikeTrack();
  const busy = useRef(false);
  const toggle = useCallback(() => {
    if (!trackId || busy.current) return;
    busy.current = true;
    const onSettled = () => {
      busy.current = false;
    };
    if (liked) unlike.mutate(trackId, { onSettled });
    else like.mutate(trackId, { onSettled });
  }, [trackId, liked, like, unlike]);
  return {
    liked,
    toggle,
    available: Boolean(trackId) && !isLocalTrackId(trackId),
  };
}
