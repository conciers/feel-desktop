/** CSS inherits this through the lyric view without rebuilding its animations. */
export function setLyricDotsPlaying(element: HTMLElement | null, playing: boolean): void {
  element?.style.setProperty("--feel-dots-play-state", playing ? "running" : "paused");
}
