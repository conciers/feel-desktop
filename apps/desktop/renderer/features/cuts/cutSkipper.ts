import {
  cutsOf,
  isTrying,
  skippedParts,
  songEnd,
  subscribeCuts,
  tryCut,
} from "./cutStore";

export interface CutPlayer {
  audio: HTMLAudioElement;
  /** the song the player is at */
  trackId: () => string | undefined;
  /** goes on as if the song was over */
  finish: () => void;
}

/** the player only reports where it is four times a second */
const WATCH_SECONDS = 1.2;
const EARLY_SECONDS = 0.02;
const NEAR_END_SECONDS = 0.3;
/** a jump back over a cut, further is a new place in the song */
const STEP_BACK_SECONDS = 15;

let held: () => boolean = () => false;
/** while this is true somebody else decides where the player is */
export function holdCuts(when: () => boolean): void {
  held = when;
}

/** plays a song without the parts that were cut out of it */
export function skipCuts({ audio, trackId, finish }: CutPlayer): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // the song that is really in the player, a new one takes a moment to load
  let loaded = audio.readyState > 0 ? trackId() : undefined;
  let last = 0;
  let over = false;

  const goTo = (seconds: number) => {
    audio.currentTime = Math.max(0, seconds);
  };

  const check = (moved = false) => {
    clearTimeout(timer);
    const id = trackId();
    if (!id || id !== loaded || held()) return;
    const at = audio.currentTime;
    const parts = skippedParts(id).map(([from, to]) => [
      from / 1000,
      to / 1000,
    ]);
    const cut = parts.find(
      ([from, to]) => at >= from! - EARLY_SECONDS && at < to! - EARLY_SECONDS,
    );
    if (!cut) {
      last = at;
      over = false;
      const next = parts.find(([from]) => from! > at);
      if (!next || audio.paused) return;
      const left = (next[0]! - at) / (audio.playbackRate || 1);
      if (left < WATCH_SECONDS)
        timer = setTimeout(check, Math.max(0, left - EARLY_SECONDS) * 1000);
      return;
    }

    const [from, to] = cut as [number, number];
    if (to >= audio.duration - NEAR_END_SECONDS) {
      if (audio.paused || over) return;
      if (isTrying(id) && songEnd(id, audio.duration) > from + 0.05) {
        // heard enough to know how the song would end
        audio.pause();
        tryCut(id, null);
        goTo(from);
        return;
      }
      over = true;
      finish();
      return;
    }
    // five seconds back from right behind a cut end up before it
    const back = moved && from > 0 && last >= to && last - at;
    if (back && back <= STEP_BACK_SECONDS) goTo(from - (to - at));
    else goTo(to);
  };

  const onLoaded = () => {
    loaded = trackId();
    last = 0;
    over = false;
    check();
  };
  const onEmptied = () => {
    clearTimeout(timer);
    loaded = undefined;
  };
  const onSeeking = () => check(true);
  const onPlay = () => {
    const id = trackId();
    const end = cutsOf(id).at(-1);
    // play after the last part that is left starts from the top
    if (
      id === loaded &&
      end &&
      end[1] / 1000 >= audio.duration - NEAR_END_SECONDS &&
      audio.currentTime >= end[0] / 1000 - EARLY_SECONDS
    ) {
      last = 0;
      goTo(0);
    }
    check();
  };
  const onMove = () => check();

  const events = [
    ["loadedmetadata", onLoaded],
    ["emptied", onEmptied],
    ["seeking", onSeeking],
    ["play", onPlay],
    ["playing", onMove],
    ["timeupdate", onMove],
    ["ratechange", onMove],
  ] as const;
  for (const [name, listener] of events) audio.addEventListener(name, listener);
  const stop = subscribeCuts(onMove);
  check();
  return () => {
    clearTimeout(timer);
    stop();
    for (const [name, listener] of events)
      audio.removeEventListener(name, listener);
  };
}
