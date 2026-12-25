import { useEffect } from "react";
import { CutEditor } from "@/features/cuts/CutEditor";
import { openCuts, useCutsOpen } from "@/features/cuts/panelStore";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { useUiLabel } from "@/languages/UiText";
import { useConnectStore } from "~/connect/connectStore";
import { Sheet } from "~/ui/Sheet";

const close = () => openCuts(false);

/** takes parts out of the song, for this phone and every other device */
export function CutSheet() {
  const uiLabel = useUiLabel();
  const open = useCutsOpen();
  const remote = useConnectStore((state) => Boolean(state.target));
  const hasSong = Boolean(usePlayerState().currentTrack);
  useEffect(() => {
    if (!hasSong) close();
  }, [hasSong]);
  return (
    <Sheet
      open={open && hasSong}
      onClose={close}
      zIndex={210}
      dark
      label={uiLabel("Clip song")}
      className="px-[18px] pb-[calc(var(--safe-bottom)+14px)]"
    >
      <CutEditor onDone={close} canListen={!remote} />
    </Sheet>
  );
}
