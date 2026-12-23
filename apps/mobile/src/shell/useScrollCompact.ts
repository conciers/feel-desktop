import { useEffect, useState } from "react";

const TRAVEL_PX = 28;

/** true while the listener scrolls down into a page, false once they come back */
export function useScrollCompact(resetKey: string): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => setCompact(false), [resetKey]);

  useEffect(() => {
    let source: EventTarget | null = null;
    let last = 0;
    let travelled = 0;
    const onScroll = (event: Event) => {
      const element = event.target as HTMLElement;
      if (!(element instanceof HTMLElement) || !element.closest("[data-page]"))
        return;
      // shelves scroll sideways, only the page itself counts
      if (element.scrollHeight - element.clientHeight < 120) return;
      if (source !== element) {
        source = element;
        last = element.scrollTop;
        travelled = 0;
        return;
      }
      const delta = element.scrollTop - last;
      last = element.scrollTop;
      travelled =
        Math.sign(delta) === Math.sign(travelled) ? travelled + delta : delta;
      if (element.scrollTop < 40) setCompact(false);
      else if (travelled > TRAVEL_PX) setCompact(true);
      else if (travelled < -TRAVEL_PX) setCompact(false);
    };
    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    return () =>
      document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  return compact;
}
