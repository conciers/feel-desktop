/** Only the currently sounding instrumental passage runs its dots. */
export function setLyricDotsPlaying(
  element: HTMLElement | null,
  playing: boolean,
  positionMs?: number,
): void {
  if (!element) return;
  element.style.setProperty(
    "--feel-dots-play-state",
    playing ? "running" : "paused",
  );
  element
    .querySelectorAll<HTMLElement>(".blyrics--instrumental")
    .forEach((line) => {
      const start = Number(line.dataset.time) * 1000,
        duration = Number(line.dataset.duration) * 1000;
      const active =
        positionMs === undefined
          ? line.classList.contains("blyrics--active")
          : Number.isFinite(start) &&
            Number.isFinite(duration) &&
            positionMs >= start &&
            positionMs < start + duration;
      line.dataset.feelDotsActive = String(playing && active);
    });
}
