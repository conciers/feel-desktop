import { useState } from "react";
import type {
  DropdownMenuItem,
  DropdownMenuProps,
} from "@/shared/ui/DropdownMenu";
import { cn } from "@/shared/lib";
import { tapFeedback } from "~/native/haptics";
import { Sheet } from "~/ui/Sheet";

export type { DropdownMenuItem, DropdownMenuProps };

export default function DropdownMenu({
  trigger,
  header,
  items,
  open: controlledOpen,
  onOpenChange,
  position,
}: DropdownMenuProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  return (
    <div
      className="relative inline-flex"
      onClick={(event) => {
        // a portal still bubbles through react, taps in the sheet end here too
        event.stopPropagation();
        if (!(event.currentTarget as Node).contains(event.target as Node))
          return;
        if (position) return;
        tapFeedback();
        setOpen(!open);
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {trigger}
      <Sheet open={open} onClose={() => setOpen(false)} zIndex={99_999}>
        <div
          data-dropdown-menu="true"
          role="menu"
          className="px-[14px] pb-[6px]"
        >
          {header && <div className="mb-[8px]">{header}</div>}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              role={item.active === undefined ? "menuitem" : "menuitemradio"}
              aria-checked={item.active}
              onClick={() => {
                tapFeedback();
                setOpen(false);
                void item.onClick();
              }}
              className={cn(
                "flex min-h-[52px] w-full items-center gap-[14px] rounded-[14px] border-0 bg-transparent px-[12px] text-left text-[16px] font-[450] transition-colors active:bg-text-primary/[0.07] disabled:opacity-40",
                item.danger ? "text-red-400" : "text-text-primary",
                item.active && "bg-text-primary/[0.06]",
              )}
            >
              {item.icon && (
                <span
                  className={cn(
                    "flex w-[22px] shrink-0 items-center justify-center [&_svg]:h-[20px] [&_svg]:w-[20px]",
                    item.danger ? "text-red-400" : "text-text-secondary",
                  )}
                >
                  {item.icon}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.active && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
