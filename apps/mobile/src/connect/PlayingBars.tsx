/** three bars that breathe while something plays */
export function PlayingBars({ paused = false }: { paused?: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-paused={paused || undefined}
      className="feel-bars inline-flex h-[11px] shrink-0 items-end gap-[2px]"
    >
      <i />
      <i />
      <i />
    </span>
  );
}
