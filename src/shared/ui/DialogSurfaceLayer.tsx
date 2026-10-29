import {
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

// Like Dialog, render outside the app shell's animated stacking context.
// Backdrop filters inside that context cannot sample the page reliably.
export function DialogSurfaceLayer({
  active,
  anchorRef,
  children,
}: {
  active: boolean;
  anchorRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const [bounds, setBounds] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!active || !anchor) return;
    const measure = () => {
      const rect = anchor.getBoundingClientRect();
      const next = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
      setBounds((old) =>
        old &&
        Object.keys(next).every(
          (key) =>
            old[key as keyof typeof next] === next[key as keyof typeof next],
        )
          ? old
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(anchor);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, anchorRef]);
  if (!bounds) return null;
  return createPortal(
    <div
      style={{
        position: "fixed",
        ...bounds,
        zIndex: 140,
        pointerEvents: "none",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
