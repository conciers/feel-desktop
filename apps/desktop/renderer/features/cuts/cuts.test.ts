import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { skipCuts } from "./cutSkipper";
import {
  cutsOf,
  mergeCuts,
  playedMs,
  setCuts,
  shareCuts,
  songEnd,
  tidyCuts,
  tryCut,
} from "./cutStore";

const SONG = 200_000;
const all = () => true;

describe("the parts of a song", () => {
  beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => void vi.useRealTimers());

  it("are put in order and joined where they touch", () => {
    expect(
      tidyCuts(
        [
          [50_000, 60_000],
          [100, 5_000],
          [55_000, 70_000],
          [90_000, 90_050],
          [190_000, 199_900],
        ],
        SONG,
      ),
    ).toEqual([
      [0, 5_000],
      [50_000, 70_000],
      [190_000, SONG],
    ]);
  });

  it("make a song shorter", () => {
    const cuts = [
      [0, 5_000],
      [190_000, SONG],
    ] as const;
    expect(playedMs(cuts, SONG)).toBe(185_000);
    setCuts("short", cuts, SONG);
    expect(songEnd("short", 200)).toBe(190);
    expect(songEnd("other", 200)).toBe(200);
    setCuts("short", [[20_000, 30_000]], SONG);
    expect(songEnd("short", 200)).toBe(200);
  });

  it("are the same list until they change", () => {
    setCuts("steady", [[1_000, 2_000]], SONG);
    expect(cutsOf("steady")).toBe(cutsOf("steady"));
    expect(cutsOf("nothing")).toBe(cutsOf(null));
  });

  it("travel to another device, the newest change wins", () => {
    setCuts("a|b", [[1_000, 2_000]], SONG);
    const note = shareCuts((id) => id === "a|b");
    expect(note).toHaveLength(1);
    vi.advanceTimersByTime(1_000);
    setCuts("a|b", [], SONG);
    // the older note changes nothing, and the other one should hear of ours
    expect(mergeCuts(note, (id) => id === "a|b")).toBe(true);
    expect(cutsOf("a|b")).toEqual([]);

    const later = note.map((line) =>
      line.replace(/\|[^|]+\|([^|]*)$/, `|${(9e12).toString(36)}|$1`),
    );
    expect(mergeCuts(later, (id) => id === "a|b")).toBe(false);
    expect(cutsOf("a|b")).toEqual([[1_000, 2_000]]);
  });

  it("does not answer a shortened list with what fell off its end", () => {
    const note: string[] = [];
    for (let i = 0; i < 400; i++) {
      vi.advanceTimersByTime(10);
      setCuts(`song-number-${i}`, [[1_000, 2_000]], SONG);
    }
    note.push(...shareCuts((id) => id.startsWith("song-number")).slice(0, 250));
    const mine = (id: string) => id.startsWith("song-number");
    expect(mergeCuts(note, mine)).toBe(false);
    vi.advanceTimersByTime(10);
    setCuts("song-number-0", [], SONG);
    expect(mergeCuts(note, mine)).toBe(true);
  });

  it("ignores broken notes", () => {
    expect(mergeCuts(["", "x", "y|zz|1", "||"], () => false)).toBe(false);
    expect(cutsOf("x")).toEqual([]);
    expect(cutsOf("y")).toEqual([]);
  });
});

describe("the player", () => {
  let audio: HTMLAudioElement & { at: number };
  let paused = false;
  let stop: () => void;
  const finish = vi.fn();
  const fire = (name: string) => audio.dispatchEvent(new Event(name));
  const playTo = (seconds: number) => {
    audio.at = seconds;
    fire("timeupdate");
  };
  const seek = (seconds: number) => {
    audio.currentTime = seconds;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    paused = false;
    finish.mockClear();
    audio = Object.assign(document.createElement("audio"), { at: 0 });
    Object.defineProperties(audio, {
      duration: { get: () => SONG / 1000 },
      paused: { get: () => paused },
      currentTime: {
        get: () => audio.at,
        set: (seconds: number) => {
          audio.at = seconds;
          fire("seeking");
        },
      },
    });
    audio.pause = () => void (paused = true);
    stop = skipCuts({ audio, trackId: () => "song", finish });
    fire("loadedmetadata");
  });
  afterEach(() => {
    stop();
    tryCut("song", null);
    setCuts("song", [], SONG);
    vi.useRealTimers();
  });

  it("jumps over a part when it gets there", () => {
    setCuts("song", [[10_000, 20_000]], SONG);
    playTo(5);
    expect(audio.at).toBe(5);
    playTo(10.1);
    expect(audio.at).toBe(20);
  });

  it("does not wait for the next report of the player", () => {
    setCuts("song", [[10_000, 20_000]], SONG);
    playTo(9.5);
    audio.at = 9.985;
    vi.advanceTimersByTime(490);
    expect(audio.at).toBe(20);
  });

  it("starts behind a cut intro", () => {
    setCuts("song", [[0, 12_000]], SONG);
    audio.at = 0;
    fire("emptied");
    fire("loadedmetadata");
    expect(audio.at).toBe(12);
  });

  it("leaves a song alone that is not loaded yet", () => {
    setCuts("song", [[10_000, 20_000]], SONG);
    fire("emptied");
    playTo(15);
    expect(audio.at).toBe(15);
  });

  it("goes back over a cut, and forward past it", () => {
    setCuts("song", [[10_000, 20_000]], SONG);
    playTo(22);
    seek(17);
    expect(audio.at).toBe(7);
    playTo(8);
    seek(13);
    expect(audio.at).toBe(20);
    // a click far away is no step back
    playTo(100);
    seek(15);
    expect(audio.at).toBe(20);
  });

  it("is over where the end was cut off, once", () => {
    setCuts("song", [[150_000, SONG]], SONG);
    playTo(149);
    expect(finish).not.toHaveBeenCalled();
    playTo(150);
    playTo(150.2);
    expect(finish).toHaveBeenCalledTimes(1);
    playTo(3);
    playTo(150);
    expect(finish).toHaveBeenCalledTimes(2);
  });

  it("starts over when play is pressed at the end", () => {
    setCuts(
      "song",
      [
        [0, 5_000],
        [150_000, SONG],
      ],
      SONG,
    );
    paused = true;
    seek(170);
    expect(finish).not.toHaveBeenCalled();
    paused = false;
    fire("play");
    expect(audio.at).toBe(5);
    expect(finish).not.toHaveBeenCalled();
  });

  it("tries a part without keeping it", () => {
    tryCut("song", [30_000, 40_000]);
    playTo(31);
    expect(audio.at).toBe(40);
    tryCut("song", null);
    playTo(31);
    expect(audio.at).toBe(31);
    tryCut("song", [150_000, SONG]);
    playTo(151);
    expect(finish).not.toHaveBeenCalled();
    expect(paused).toBe(true);
    expect(cutsOf("song")).toEqual([]);
  });
});
