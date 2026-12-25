import { useEffect, type ReactNode } from "react";
import { CutEditor, type Along } from "./CutEditor";
import { LEAST_LEFT_MS } from "./cutStore";
import { keepCutsOpen, openCuts, useCutsOpen } from "./panelStore";
import { usePlaying } from "./useCuts";
import "./cuts.css";

const done = () => openCuts(false);

function Editing(props: {
  id: string;
  durationMs: number;
  canListen?: boolean;
  along?: Along;
}) {
  useEffect(keepCutsOpen, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // only the editor closes, not the player around it
      event.stopPropagation();
      event.preventDefault();
      done();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return <CutEditor {...props} onDone={done} />;
}

/** a player's bar and times, they turn into the editor while a song is cut */
export function CutSwap({
  children,
  canListen,
  along,
}: {
  children: ReactNode;
  canListen?: boolean;
  along?: Along;
}) {
  const open = useCutsOpen();
  const id = usePlaying((state) => state.currentTrack?.id);
  const durationMs = usePlaying(
    (state) => state.durationMs || state.currentTrack?.durationMs || 0,
  );
  const cutting = open && !!id && durationMs > LEAST_LEFT_MS;
  return (
    <div className="feel-cut-swap" data-cutting={cutting || undefined}>
      {cutting ? (
        <Editing
          key={id}
          id={id}
          durationMs={durationMs}
          canListen={canListen}
          along={along}
        />
      ) : (
        children
      )}
    </div>
  );
}
