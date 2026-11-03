import { SETTINGS_GLASS_SURFACE } from "./dialogSurface";
import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void | Promise<void>;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  /** persistent highlight for the currently selected option */
  active?: boolean;
}

export interface DropdownMenuProps {
  trigger: React.ReactNode;
  header?: React.ReactNode;
  items: DropdownMenuItem[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  position?: { x: number; y: number } | null;
  side?: "top" | "bottom";
  align?: "start" | "end";
}

function useFixedStyle(
  menuRef: RefObject<HTMLDivElement | null>,
  isFixed: boolean,
  position: { x: number; y: number } | null | undefined,
  open: boolean,
  side: "top" | "bottom" = "bottom",
  align: "start" | "end" = "start",
): React.CSSProperties {
  const [style, setStyle] = useState<React.CSSProperties>(() =>
    position ? { left: position.x, top: position.y } : {},
  );

  useLayoutEffect(() => {
    if (!isFixed || !position || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const height = Math.max(rect.height, menuRef.current.scrollHeight);
    let left = align === "end" ? position.x - rect.width : position.x;
    let top = side === "top" ? position.y - height : position.y;
    let maxHeight: number | undefined;

    if (left + rect.width > window.innerWidth) {
      left = window.innerWidth - rect.width - 8;
    }
    if (left < 8) left = 8;

    const spaceBelow = window.innerHeight - position.y - 8;
    const spaceAbove = position.y - 16;
    if (side !== "top" && height > spaceBelow) {
      if (spaceAbove > spaceBelow) {
        maxHeight = Math.min(height, spaceAbove);
        top = position.y - maxHeight - 8;
      } else {
        maxHeight = spaceBelow;
      }
    }
    if (side === "top" && height > spaceAbove + 8) {
      maxHeight = spaceAbove + 8;
      top = 8;
    }
    if (top < 8) top = 8;

    setStyle({ left, top, maxHeight });
  }, [isFixed, position, open, menuRef, side, align]);

  return style;
}

export default function DropdownMenu({
  trigger,
  header,
  items,
  open: controlledOpen,
  onOpenChange,
  position,
  side = "bottom",
  align = "start",
}: DropdownMenuProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [computedPos, setComputedPos] = useState<{
    x: number;
    y: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!position && open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const x = align === "end" ? rect.right : rect.left;
      const y = side === "top" ? rect.top - 4 : rect.bottom + 4;
      setComputedPos({ x, y });
    }
  }, [open, position, side, align]);

  const targetPos = position || computedPos;
  const isFixed = Boolean(targetPos);
  const fixedStyle = useFixedStyle(
    menuRef,
    isFixed,
    targetPos,
    open,
    side,
    align,
  );

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        menuRef.current?.contains(e.target as Node) ||
        containerRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  const menuContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dropdown-menu"
          ref={menuRef}
          data-dropdown-menu="true"
          role="menu"
          onKeyDown={(event) => {
            const buttons = Array.from(
              menuRef.current?.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)",
              ) || [],
            );
            const index = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            );
            let next: number | undefined;
            if (event.key === "ArrowDown") next = (index + 1) % buttons.length;
            if (event.key === "ArrowUp")
              next = (index - 1 + buttons.length) % buttons.length;
            if (event.key === "Home") next = 0;
            if (event.key === "End") next = buttons.length - 1;
            if (next !== undefined) {
              event.preventDefault();
              event.stopPropagation();
              buttons[next]?.focus();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              containerRef.current?.querySelector("button")?.focus();
            }
            if (event.key === "Tab") setOpen(false);
          }}
          initial={{ opacity: 0, scale: 0.96, y: side === "top" ? 2 : -2 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: side === "top" ? 2 : -2 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className={`${SETTINGS_GLASS_SURFACE} overflow-y-auto overscroll-contain rounded-[11px] p-[4px] ${header ? "w-[248px] !bg-[#111]/95 border border-white/10" : "min-w-[160px] border-0"} bg-black/[0.05] dark:bg-white/[0.07] backdrop-blur-2xl backdrop-saturate-150 ${
            isFixed
              ? "fixed z-[99999]"
              : side === "top"
                ? "absolute right-0 bottom-full mb-1 z-50"
                : "absolute right-0 top-full mt-1 z-50"
          }`}
          style={isFixed ? fixedStyle : {}}
          onClick={(e) => e.stopPropagation()}
        >
          {header}
          <div className="flex flex-col gap-[1px]">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                role={item.active === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={
                  item.active === undefined ? undefined : item.active
                }
                onClick={async (e) => {
                  e.stopPropagation();
                  setOpen(false);
                  await item.onClick();
                }}
                className={`${item.separatorBefore ? "mt-2 border-t border-white/10 !rounded-t-none pt-2 !h-[40px]" : ""} group flex w-full h-[30px] items-center gap-[8px] rounded-[8px] px-[9px] text-[13px] font-normal transition-colors border-none bg-transparent text-left cursor-pointer select-none outline-none ${
                  item.danger
                    ? "text-red-400 hover:bg-red-500/10 hover:text-red-400"
                    : "text-text-primary hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                } ${
                  item.active ? "bg-black/[0.05] dark:bg-white/[0.08]" : ""
                } disabled:pointer-events-none disabled:opacity-40`}
                aria-current={item.active ? "true" : undefined}
                style={{
                  fontFamily: "var(--font-inter), sans-serif",
                  ...(item.separatorBefore
                    ? { borderTop: "1px solid rgba(255,255,255,.07)" }
                    : {}),
                }}
              >
                {item.icon && (
                  <span
                    className={`shrink-0 flex items-center justify-center text-[15px] ${
                      item.danger
                        ? "text-red-400"
                        : "text-text-secondary group-hover:text-text-primary"
                    } transition-colors`}
                  >
                    {item.icon}
                  </span>
                )}
                <span className="truncate flex-1">{item.label}</span>
                {item.id === "add-to-playlist" && (
                  <span
                    aria-hidden="true"
                    className="text-text-secondary text-lg"
                  >
                    ›
                  </span>
                )}
                {item.active && (
                  <span aria-hidden="true" className="ml-3 text-text-primary">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div
      ref={containerRef}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          containerRef.current?.querySelector("button")?.focus();
          return;
        }
        if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault();
          setOpen(true);
          requestAnimationFrame(() => {
            const buttons = Array.from(
              menuRef.current?.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)",
              ) || [],
            );
            (event.key === "ArrowUp"
              ? buttons[buttons.length - 1]
              : buttons.find(
                  (b) => b.getAttribute("aria-checked") === "true",
                ) || buttons[0]
            )?.focus();
          });
        }
      }}
      onClick={(e) => {
        if (!position) {
          e.stopPropagation();
          setOpen(!open);
        }
      }}
    >
      {trigger}
      {isFixed && typeof document !== "undefined"
        ? createPortal(menuContent, document.body)
        : menuContent}
    </div>
  );
}
