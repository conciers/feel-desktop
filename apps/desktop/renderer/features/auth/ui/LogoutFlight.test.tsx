import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LogoutFlight, flightPath, hasDeparture, land } from "./LogoutFlight";

const listeners = vi.hoisted(() => new Set<any>());
vi.mock("../store/authStore", () => ({
  useAuthStore: {
    subscribe: (listener: any) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  },
}));

const change = (from: string, to: string) =>
  listeners.forEach((listener) => listener({ status: to }, { status: from }));

describe("LogoutFlight", () => {
  let unmount: () => void;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    document.body.innerHTML = `<div id="app"><div class="app-shell-enter"><a class="sidebar-rail-logo"><img></a><p>Home</p></div></div><main></main><i id="host"></i>`;
    const root = createRoot(document.getElementById("host")!);
    await act(async () => root.render(<LogoutFlight />));
    unmount = () => act(() => root.unmount());
  });
  afterEach(() => {
    unmount();
    vi.runAllTimers();
    delete document.documentElement.dataset.powerSaving;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps the last look of the app when someone logs out", () => {
    change("authenticated", "anonymous");
    expect(hasDeparture()).toBe(true);
    const picture = document.querySelector<HTMLElement>(".feel-departure")!;
    expect(picture.textContent).toBe("Home");
    expect(picture.getAttribute("aria-hidden")).toBe("true");
  });

  it("does nothing for any other change", () => {
    change("initializing", "anonymous");
    change("anonymous", "authenticated");
    expect(document.querySelector(".feel-departure")).toBeNull();
  });

  it("stays still while saving power", () => {
    document.documentElement.dataset.powerSaving = "on";
    change("authenticated", "anonymous");
    expect(hasDeparture()).toBe(false);
  });

  it("goes away when the login screen never comes", () => {
    change("authenticated", "anonymous");
    vi.advanceTimersByTime(1500);
    expect(hasDeparture()).toBe(false);
    expect(document.querySelector(".feel-departure")).toBeNull();
  });

  it("is taken over once", () => {
    change("authenticated", "anonymous");
    const frame = document.querySelector("main")!;
    land(frame, document.createElement("span"));
    expect(hasDeparture()).toBe(false);
    expect(land(frame, document.createElement("span"))).toBe(false);
  });
});

describe("flightPath", () => {
  it("starts at the logo of the app and ends at its own place", () => {
    const path = flightPath({ x: -80, y: -240, scale: 0.25 });
    expect(path[0].transform).toBe(
      "translate(-80.00px, -240.00px) scale(0.2500)",
    );
    expect(path.at(-1)!.transform).toMatch(
      /^translate\(-?0\.00px, -?0\.00px\) scale\(1\.0000\)$/,
    );
  });
});
