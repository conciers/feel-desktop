import { pressFeedback } from "~/native/haptics";

const HOLD_MS = 420;
const SLOP_PX = 10;

/**
 * The renderer opens its menus on a right click. On a touch screen that is a
 * long press, which webviews report for links and images but not for rows, so
 * it is made here for everything and the finger lifting afterwards is no tap.
 */
export function installLongPress(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start = { x: 0, y: 0 };
  let swallowClick = false;
  let ours = false;

  const cancel = () => clearTimeout(timer);

  window.addEventListener(
    "pointerdown",
    (event) => {
      cancel();
      swallowClick = false;
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      const target = event.target as Element;
      if (target.closest("input, textarea, [role=slider], [data-no-hold]"))
        return;
      start = { x: event.clientX, y: event.clientY };
      timer = setTimeout(() => {
        ours = true;
        const handled = !target.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: start.x,
            clientY: start.y,
          }),
        );
        ours = false;
        if (!handled) return;
        swallowClick = true;
        pressFeedback();
      }, HOLD_MS);
    },
    { capture: true, passive: true },
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP_PX
      )
        cancel();
    },
    { capture: true, passive: true },
  );
  for (const type of ["pointerup", "pointercancel", "scroll"] as const)
    window.addEventListener(type, cancel, { capture: true, passive: true });

  window.addEventListener(
    "contextmenu",
    (event) => {
      if (ours) return;
      const field = (event.target as Element).closest?.("input, textarea");
      if (field) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}
