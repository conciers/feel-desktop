import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RateGlide, type Sound } from "./rateGlide";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function player() {
  const heard: Sound[] = [];
  const done = vi.fn();
  const glide = new RateGlide(
    (sound) => heard.push(sound),
    () => Date.now(),
  );
  return { heard, done, glide };
}

const steps = (values: number[]) =>
  values.slice(1).map((value, index) => value - values[index]!);

it("gets deeper bit by bit and arrives in about a second", () => {
  const { heard, done, glide } = player();
  glide.to({ rate: 1, semitones: 0 }, { rate: 0.8, semitones: -3.9 }, done);
  vi.advanceTimersByTime(500);
  expect(done).not.toHaveBeenCalled();
  expect(heard.at(-1)!.rate).toBeLessThan(0.95);
  expect(heard.at(-1)!.rate).toBeGreaterThan(0.8);
  vi.advanceTimersByTime(1500);
  expect(done).toHaveBeenCalledTimes(1);
  expect(glide.active).toBe(false);
  const pitch = heard.map((sound) => sound.semitones);
  // always down, never past the goal, no step an ear would hear as a jump
  expect(Math.max(...steps(pitch))).toBeLessThan(0);
  expect(Math.min(...pitch)).toBeGreaterThan(-3.9);
  expect(Math.min(...steps(pitch))).toBeGreaterThan(-0.35);
});

it("turns around softly when the goal changes on the way", () => {
  const { heard, done, glide } = player();
  glide.to({ rate: 1, semitones: 0 }, { rate: 0.5, semitones: 0 }, done);
  vi.advanceTimersByTime(300);
  const middle = heard.at(-1)!.rate;
  glide.to({ rate: 1, semitones: 0 }, { rate: 1, semitones: 0 }, done);
  vi.advanceTimersByTime(60);
  expect(Math.abs(heard.at(-1)!.rate - middle)).toBeLessThan(0.06);
  vi.advanceTimersByTime(3000);
  expect(done).toHaveBeenCalledTimes(1);
});
