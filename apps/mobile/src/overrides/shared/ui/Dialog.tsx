import type { DialogProps } from "@/shared/ui/Dialog";
import { Sheet } from "~/ui/Sheet";

export type { DialogProps };

/** every desktop dialog becomes a sheet. fixed desktop heights turn into tall sheets */
export default function Dialog({
  open,
  onOpenChange,
  children,
  className = "",
  zIndex,
}: DialogProps) {
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      zIndex={zIndex}
      tall={/(^|\s)h-\[\d+px\]/.test(className)}
      className={className
        .replace(/(^|\s)!?(max-)?h-\[[^\]]+\]/g, " ")
        .replace(/(^|\s)pt-\[\d+px\]/g, " ")}
    >
      {children}
    </Sheet>
  );
}
