import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isOff, whenLoaded } from "./handover";

let status: string | null = "loading";
let listener = () => {};
const stop = vi.fn();
const wait = () =>
  whenLoaded(
    () => status,
    (next) => {
      listener = next;
      return stop;
    },
  );

beforeEach(() => {
  vi.useFakeTimers();
  status = "loading";
  stop.mockClear();
});
afterEach(() => void vi.useRealTimers());

it("waits until the other device plays", async () => {
  const result = wait();
  listener();
  expect(stop).not.toHaveBeenCalled();
  status = "playing";
  listener();
  expect(await result).toBe("playing");
  expect(stop).toHaveBeenCalledOnce();
});

it("is done at once when it plays already", async () => {
  status = "playing";
  expect(await wait()).toBe("playing");
});

it("does not wait forever", async () => {
  const result = wait();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(await result).toBeNull();
});

it("leaves small differences alone", () => {
  expect(isOff(10_000, 10_300)).toBe(false);
  expect(isOff(10_000, 11_000)).toBe(true);
});
