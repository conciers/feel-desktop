// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";
import {
  elsewhereChanged,
  elsewhereClock,
  installElsewhere,
  mediaKeyElsewhere,
  routed,
  shown,
} from "./elsewhere";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const store = create<any>(() => ({ status: "paused", volume: 0.3 }));
const engine = {
  name: "here",
  getSnapshot: () => store.getState(),
  subscribe: (listener: any) => store.subscribe(listener),
  pause: vi.fn(function (this: any) {
    return this.name;
  }),
  mute: vi.fn(),
};
const player = routed(engine);
const shownStore = shown(store);
let other: any;
const routes = { pause: vi.fn(), togglePlayPause: vi.fn() };

beforeEach(() => {
  store.setState({ status: "paused", volume: 0.3 });
  other = null;
  installElsewhere({ view: () => other, positionMs: () => 61_500, routes });
});
afterEach(() => {
  installElsewhere(null);
  vi.clearAllMocks();
});

describe("the player on screen", () => {
  it("is this computer's until another device is controlled", () => {
    expect(player.pause()).toBe("here");
    expect(player.getSnapshot().volume).toBe(0.3);
    expect(elsewhereClock(store.getState())).toBeNull();
    expect(mediaKeyElsewhere("PAUSE_REQUESTED", store.getState())).toBe(false);

    other = { status: "playing", volume: 0.9 };
    player.pause();
    expect(engine.pause).toHaveBeenCalledTimes(1);
    expect(routes.pause).toHaveBeenCalledTimes(1);
    expect(player.getSnapshot().volume).toBe(0.9);
    // what the other device cannot do still happens here
    player.mute();
    expect(engine.mute).toHaveBeenCalledTimes(1);
    expect(elsewhereClock(store.getState())).toEqual({
      currentTime: 61.5,
      paused: false,
      seeking: false,
    });
    expect(mediaKeyElsewhere("PAUSE_REQUESTED", store.getState())).toBe(true);
    expect(routes.togglePlayPause).toHaveBeenCalledTimes(1);
  });

  it("tells its listeners about both, and only what they can see", () => {
    const seen = vi.fn();
    const stop = shownStore.subscribe(seen);
    other = { status: "playing", volume: 0.9 };
    elsewhereChanged();
    expect(seen).toHaveBeenLastCalledWith(
      other,
      expect.objectContaining({ volume: 0.3 }),
    );
    store.setState({ volume: 0.1 });
    expect(seen).toHaveBeenCalledTimes(1);
    other = null;
    elsewhereChanged();
    expect(seen.mock.lastCall?.[0].volume).toBe(0.1);
    stop();
    store.setState({ volume: 0.2 });
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("works as a hook and still writes to this computer", async () => {
    const root = createRoot(document.createElement("div"));
    let volume = 0;
    const View = () => {
      volume = shownStore((state: any) => state.volume);
      return null;
    };
    await act(async () => root.render(createElement(View)));
    expect(volume).toBe(0.3);
    await act(async () => shownStore.setState({ volume: 0.5 }));
    expect(volume).toBe(0.5);
    await act(async () => {
      other = { status: "playing", volume: 0.8 };
      elsewhereChanged();
    });
    expect(volume).toBe(0.8);
    await act(async () => root.unmount());
  });
});
