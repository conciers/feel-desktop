import { useEffect } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import mark from "~/assets/feel-mark.svg";

export interface AuraProps {
  size?: number;
  /** any change gives the light a nudge: a key press, a new step */
  pulse?: string | number;
  /** changes shake the mark, for "that did not work" */
  shake?: string | number | null;
  /** spins fast while something is being waited for */
  busy?: boolean;
}

/** the feel mark in front of its prism light, the app's living logo */
export function Aura({ size = 88, pulse, shake, busy = false }: AuraProps) {
  const reduced = useReducedMotion();
  const energy = useMotionValue(0);
  const spring = useSpring(energy, { stiffness: 170, damping: 15 });
  const scale = useTransform(spring, [0, 1], [1, 1.28]);
  const opacity = useTransform(spring, [0, 1], [0.42, 0.85]);

  useEffect(() => {
    if (reduced || pulse === undefined) return;
    energy.set(0.9);
    const timer = setTimeout(() => energy.set(0), 130);
    return () => clearTimeout(timer);
  }, [pulse, reduced, energy]);

  useEffect(() => energy.set(busy ? 1 : 0), [busy, energy]);

  return (
    <motion.div
      key={shake ? `shake-${shake}` : "calm"}
      animate={shake && !reduced ? { x: [0, -11, 10, -7, 5, 0] } : { x: 0 }}
      transition={{ duration: 0.42 }}
      className="relative grid place-items-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <motion.span
        style={{ scale, opacity }}
        className="absolute inset-[-85%] rounded-full"
      >
        <span
          className={`feel-prism absolute inset-[16%] rounded-full ${busy ? "is-busy" : ""}`}
        />
      </motion.span>
      <img
        src={mark}
        alt=""
        draggable={false}
        className="relative w-full select-none"
      />
    </motion.div>
  );
}

const BLOOM_MS = 900;

/** floods the screen with prism light, whatever changes underneath is hidden */
export function bloom(origin?: { x: number; y: number }): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("div");
  layer.className = "feel-bloom";
  layer.style.setProperty("--x", `${origin?.x ?? innerWidth / 2}px`);
  layer.style.setProperty("--y", `${origin?.y ?? innerHeight / 2}px`);
  layer.append(document.createElement("i"));
  document.body.append(layer);
  setTimeout(() => layer.remove(), BLOOM_MS);
}
