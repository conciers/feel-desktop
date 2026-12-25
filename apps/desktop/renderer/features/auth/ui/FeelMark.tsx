import { useEffect, useRef, type CSSProperties, type Ref } from "react";
import mark from "@/assets/logo.svg";
import "./feelMark.css";

export interface FeelMarkProps {
  size: number;
  /** any change gives the mark a nudge: a key press, a new step */
  pulse?: string | number;
  /** each new count shakes the mark, for "that did not work" */
  shake?: number;
  /** breathes while something is being waited for */
  busy?: boolean;
  ref?: Ref<HTMLSpanElement>;
}

/** where the mark waits in the middle of the window before the page around it appears */
export const MARK_SIZE = 104;
export const MARK_LIFT = 76;

/** the app's living logo: just the mark, nothing behind it */
export function FeelMark({
  size,
  pulse,
  shake = 0,
  busy = false,
  ref,
}: FeelMarkProps) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = image.current;
    if (!element || !pulse) return;
    element.dataset.pulse = "";
    const timer = setTimeout(() => delete element.dataset.pulse, 90);
    return () => {
      clearTimeout(timer);
      delete element.dataset.pulse;
    };
  }, [pulse]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="feel-mark"
      style={{ "--mark-size": `${size}px` } as CSSProperties}
    >
      <span
        key={shake}
        className="feel-mark-body"
        data-shake={shake > 0 || undefined}
        data-busy={busy || undefined}
      >
        <img ref={image} src={mark} alt="" draggable={false} />
      </span>
    </span>
  );
}

const BLOOM_MS = 900;

/** floods the window with prism light, whatever changes underneath is hidden */
export function bloom(from: Element, frame: Element): void {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const origin = from.getBoundingClientRect();
  const box = frame.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = "feel-bloom";
  // the window is see-through around the rounded frame
  Object.assign(layer.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: getComputedStyle(frame).borderRadius,
  });
  layer.style.setProperty("--x", `${origin.x + origin.width / 2 - box.x}px`);
  layer.style.setProperty("--y", `${origin.y + origin.height / 2 - box.y}px`);
  layer.append(document.createElement("i"));
  document.body.append(layer);
  setTimeout(() => layer.remove(), BLOOM_MS);
}
