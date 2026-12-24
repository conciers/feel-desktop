const PRESSABLE = 'button, a[href], [role="button"]';

/**
 * Marks what is held down with `data-pressed`, for the press styles in
 * polish.css. `:active` is not enough: it stays off for many of the app's
 * buttons, as they were seen not to move at all under the pointer.
 */
export function installPressFeedback(target: Window = window): () => void {
  let pressed: Element | null = null;

  const release = () => {
    pressed?.removeAttribute("data-pressed");
    pressed = null;
  };
  // the window's own blur; focus moving between elements passes here too
  const leave = (event: Event) => {
    if (!(event.target instanceof Element)) release();
  };
  const press = (event: PointerEvent) => {
    release();
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const element = event.target.closest(PRESSABLE);
    if (!element || element.matches(":disabled, [aria-disabled='true']"))
      return;
    pressed = element;
    element.setAttribute("data-pressed", "");
  };

  const ends = ["pointerup", "pointercancel", "dragstart"] as const;
  target.addEventListener("pointerdown", press, true);
  for (const type of ends) target.addEventListener(type, release, true);
  target.addEventListener("blur", leave, true);
  return () => {
    release();
    target.removeEventListener("pointerdown", press, true);
    for (const type of ends) target.removeEventListener(type, release, true);
    target.removeEventListener("blur", leave, true);
  };
}
