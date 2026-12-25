import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cutTime, movePart } from "./CutEditor";
import { CutSwap } from "./CutSwap";
import { cutsOf, setCuts } from "./cutStore";
import { openCuts } from "./panelStore";

const player = vi.hoisted(() => ({
  state: {} as any,
  listeners: new Set<() => void>(),
  seek: vi.fn(),
}));
vi.mock("@/features/player/engine/playerEngine", () => ({
  playerEngine: {
    getSnapshot: () => player.state,
    subscribe: (listener: () => void) => {
      player.listeners.add(listener);
      return () => player.listeners.delete(listener);
    },
    seek: player.seek,
    togglePlayPause: vi.fn(),
  },
}));
vi.mock("@/languages/UiText", () => ({
  useUiLabel: () => (text: string) => text,
}));

const SONG = 200_000;

describe("CutEditor", () => {
  let unmount: () => void;
  const button = (name: string) =>
    [...document.querySelectorAll<HTMLElement>("button")].find(
      (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
    )!;
  const click = (name: string) =>
    act(async () =>
      button(name).dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
  const drag = (target: string, from: number, to: number) =>
    act(async () => {
      const element = document.querySelector(target)!;
      const send = (name: string, x: number) =>
        element.dispatchEvent(
          new PointerEvent(name, {
            bubbles: true,
            cancelable: true,
            button: 0,
            pointerId: 1,
            clientX: x,
          }),
        );
      send("pointerdown", from);
      if (to !== from) send("pointermove", to);
      send("pointerup", to);
    });

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    player.seek.mockClear();
    player.state = {
      status: "playing",
      positionMs: 40_000,
      durationMs: SONG,
      currentTrack: { id: "song", title: "A song", artists: "Somebody" },
    };
    setCuts("song", [], SONG);
    document.body.innerHTML = `<i id="host"></i>`;
    const root = createRoot(document.getElementById("host")!);
    await act(async () =>
      root.render(
        <CutSwap>
          <i id="bar" />
        </CutSwap>,
      ),
    );
    expect(document.getElementById("bar")).toBeTruthy();
    await act(async () => openCuts());
    // one pixel is one second
    document.querySelector<HTMLElement>(
      ".feel-cut-bar",
    )!.getBoundingClientRect = () => ({ left: 0, width: 200 }) as DOMRect;
    unmount = () => act(() => root.unmount());
  });
  afterEach(async () => {
    await act(async () => openCuts(false));
    unmount();
    vi.unstubAllGlobals();
  });

  const time = () => document.querySelector("output")!.textContent;

  it("takes the place of the bar and starts at what is heard", async () => {
    expect(document.getElementById("bar")).toBeNull();
    expect(time()).toBe("0:40.0");
    await drag("[data-grip=to]", 50, 60);
    expect(time()).toBe("1:00.0");
  });

  it("gives the bar back when it is done, and with Escape", async () => {
    await click("Done");
    expect(document.getElementById("bar")).toBeTruthy();
    await act(async () => openCuts());
    const onKey = vi.fn();
    window.addEventListener("keydown", onKey);
    await act(async () =>
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    window.removeEventListener("keydown", onKey);
    expect(document.getElementById("bar")).toBeTruthy();
    // the player does not hear of it
    expect(onKey).not.toHaveBeenCalled();
  });

  it("cuts the picked part out and puts it back", async () => {
    await drag(".feel-cut-lane", 120, 60);
    await click("Cut out");
    expect(cutsOf("song")).toEqual([[60_000, 120_000]]);
    await click("Put back");
    expect(cutsOf("song")).toEqual([]);
  });

  it("changes a cut by its handles", async () => {
    await click("Cut out");
    await drag("[data-grip=to]", 50, 70);
    expect(cutsOf("song")).toEqual([[40_000, 70_000]]);
    await click("Cut to: earlier");
    expect(cutsOf("song")).toEqual([[40_000, 69_900]]);
    await click("Put back");
    expect(cutsOf("song")).toEqual([]);
  });

  it("opens a cut that is clicked, and seeks everywhere else", async () => {
    await act(async () => setCuts("song", [[100_000, 110_000]], SONG));
    await drag(".feel-cut-lane", 20, 20);
    expect(player.seek).toHaveBeenLastCalledWith(20_000);
    await drag(".feel-cut-lane", 105, 105);
    expect(player.seek).toHaveBeenCalledTimes(1);
    expect(button("Put back")).toBeTruthy();
  });

  it("does not cut the whole song away", async () => {
    await drag(".feel-cut-lane", 0, 200);
    await click("Cut out");
    expect(cutsOf("song")).toEqual([]);
    expect(document.querySelector("[role=status]")!.textContent).toContain(
      "has to stay",
    );
  });

  it("plays from shortly before the part to hear the cut", async () => {
    await click("Listen");
    expect(player.seek).toHaveBeenLastCalledWith(37_000, true);
    expect(cutsOf("song")).toEqual([]);
  });

  it("keeps parts inside of the song", () => {
    expect(movePart([5_000, 9_000], "both", -9_000, SONG)).toEqual([0, 4_000]);
    expect(movePart([5_000, 9_000], "from", 9_000, SONG)).toEqual([
      8_800, 9_000,
    ]);
    expect(movePart([5_000, 9_000], "to", 1e9, SONG)).toEqual([5_000, SONG]);
    expect(cutTime(67_449)).toBe("1:07.4");
  });
});
