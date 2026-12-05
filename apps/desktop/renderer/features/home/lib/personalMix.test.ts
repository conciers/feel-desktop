import { describe, expect, it } from "vitest";
import {
  assemblePersonalMix,
  selectMixSeeds,
  type MixSeed,
} from "./personalMix";
import type { Track } from "@/shared/contracts/track";

const seed = (id: string, artist: string, listens: number): MixSeed => ({
  id,
  artists: [artist],
  listens,
  seconds: listens * 180,
});
const track = (id: string, artist: string, title = id): Track => ({
  id,
  title,
  artists: [{ id: artist, name: artist }],
  durationMs: 180000,
});

describe("personal discovery mix", () => {
  it("anchors on the most-played songs instead of forcing unrelated artists", () => {
    expect(
      selectMixSeeds(
        [
          seed("a", "A", 30),
          seed("b", "A", 25),
          seed("c", "B", 15),
          seed("d", "C", 3),
          seed("skip", "D", 0),
        ],
        3,
      ).map((s) => s.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("leads with related discoveries and removes seeds and duplicate recordings", () => {
    const result = assemblePersonalMix(
      [seed("seed", "Favorite", 20)],
      [
        [
          track("seed", "Favorite"),
          track("known", "Favorite"),
          track("new", "New artist", "Song"),
        ],
        [
          track("other", "Other artist"),
          track("duplicate", "New artist", "Song"),
        ],
      ],
    );
    expect(result.map((t) => t.id)).toEqual(["known", "other", "duplicate"]);
  });

  it("limits artist repetition and survives one unavailable radio", () => {
    const result = assemblePersonalMix(
      [seed("seed", "Favorite", 20)],
      [
        [],
        Array.from({ length: 8 }, (_, i) => track(`a${i}`, "Same artist")),
        [track("different", "Different artist")],
      ],
    );
    expect(
      result.filter((t) => t.artists[0].name === "Same artist"),
    ).toHaveLength(3);
    expect(result.some((t) => t.id === "different")).toBe(true);
    expect(assemblePersonalMix([], [])).toEqual([]);
  });
});
