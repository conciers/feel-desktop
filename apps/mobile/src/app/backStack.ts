import { useEffect, useRef } from "react";
import { notify, onNative } from "~/native/host";

type Handler = () => void;

const stack: Handler[] = [];
let fallback: () => boolean = () => false;

/** closes the top-most open layer, or goes back a page. false = nothing left */
export function goBack(): boolean {
  const top = stack.at(-1);
  if (top) {
    top();
    return true;
  }
  return fallback();
}

export function setBackFallback(next: () => boolean): () => void {
  fallback = next;
  return () => {
    if (fallback === next) fallback = () => false;
  };
}

export function pushBack(handler: Handler): () => void {
  stack.push(handler);
  return () => {
    const index = stack.indexOf(handler);
    if (index >= 0) stack.splice(index, 1);
  };
}

/** while `active`, the system back gesture runs `onBack` */
export function useBack(active: boolean, onBack: Handler): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    return pushBack(() => latest.current());
  }, [active]);
}

export function installBackButton(): void {
  onNative("back", () => {
    if (!goBack()) notify("app.background");
  });
}
