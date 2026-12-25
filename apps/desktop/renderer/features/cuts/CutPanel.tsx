import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useUiLabel } from "@/languages/UiText";
import { CutEditor } from "./CutEditor";
import { openCuts, useCutsOpen } from "./panelStore";
import { startCuts } from "./startCuts";
import { usePlaying } from "./useCuts";

/** the desktop's place for the editor: glass above everything that plays */
export function CutPanel() {
  const uiLabel = useUiLabel();
  const open = useCutsOpen();
  const hasSong = usePlaying((state) => !!state.currentTrack);
  useEffect(startCuts, []);
  useEffect(() => {
    if (!hasSong) openCuts(false);
  }, [hasSong]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // the player underneath stays open
      event.stopPropagation();
      event.preventDefault();
      openCuts(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="cuts"
          role="dialog"
          aria-label={uiLabel("Clip song")}
          data-theme="dark"
          data-no-window-drag
          className="feel-cut-panel dark"
          initial={{ opacity: 0, y: 28, scale: 0.97, x: "-50%" }}
          animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
          exit={{ opacity: 0, y: 20, scale: 0.98, x: "-50%" }}
          transition={{ type: "spring", stiffness: 340, damping: 32 }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <button
            type="button"
            className="feel-cut-close"
            aria-label={uiLabel("Close")}
            onClick={() => openCuts(false)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6 6 18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <CutEditor onDone={() => openCuts(false)} />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
