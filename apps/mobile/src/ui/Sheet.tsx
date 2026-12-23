import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import { cn } from "@/shared/lib";
import { useBack } from "~/app/backStack";

export const SPRING = { type: "spring", stiffness: 320, damping: 34 } as const;
export const EASE = [0.22, 1, 0.36, 1] as const;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  zIndex?: number;
  /** fills the screen up to the status bar instead of hugging its content */
  tall?: boolean;
  label?: string;
  /** stays dark in the light theme, for sheets above the player */
  dark?: boolean;
}

/** the phone's one modal surface: glass that rises from the bottom and is thrown back down */
export function Sheet({
  open,
  onClose,
  children,
  className,
  style,
  zIndex = 200,
  tall = false,
  label,
  dark = false,
}: SheetProps) {
  const drag = useDragControls();
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  useBack(open, onClose);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const height = panel.current?.offsetHeight ?? 400;
    if (info.velocity.y > 520 || info.offset.y > height * 0.32) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="scrim"
          data-dialog-backdrop="true"
          className="fixed inset-0 bg-black/45"
          style={{ zIndex: zIndex - 1 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
        />
      )}
      {open && (
        <div
          key="sheet"
          data-dialog-container="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center"
          style={{
            zIndex,
            top: "var(--safe-top)",
            bottom: "var(--keyboard, 0px)",
          }}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            data-theme={dark ? "dark" : undefined}
            className={cn(
              "feel-sheet pointer-events-auto absolute inset-x-0 bottom-0 mx-auto flex max-h-[calc(100%-10px)] w-full max-w-[560px] flex-col",
              tall && "h-[calc(100%-10px)]",
              dark && "dark",
            )}
            style={style}
            initial={reduced ? { opacity: 0 } : { y: "104%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "104%" }}
            transition={reduced ? { duration: 0.12 } : SPRING}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 1 }}
            onDragEnd={onDragEnd}
          >
            <div
              className="flex shrink-0 cursor-grab touch-none justify-center pb-[10px] pt-[10px]"
              onPointerDown={(event) => drag.start(event)}
            >
              <span className="h-[4px] w-[38px] rounded-full bg-text-primary/20" />
            </div>
            <div
              className={cn(
                "feel-sheet-body flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain",
                className,
              )}
            >
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
