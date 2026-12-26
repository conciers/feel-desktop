import { useMemo } from "react";
import type { LyricsClock } from "@/features/player/ui/BraccatoLyricsView";
import { useConnectStore } from "./connectStore";
import { positionAt } from "./remotePlayer";

/** drives the lyrics while another device plays, undefined = audio of this one */
export function useOtherClock(): LyricsClock | undefined {
  const status = useConnectStore((state) => state.remote?.status);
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
