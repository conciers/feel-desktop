import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  status: "anonymous",
  user: { id: "new-user" },
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (selector: (state: typeof auth) => unknown) => selector(auth),
}));
vi.mock("@/shared/api/auth-session", () => ({ getAuthSession: () => null }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: {
    div: ({ children, initial, animate, exit, transition, ...props }: any) => (
      <div {...props}>{children}</div>
    ),
  },
}));
import { FirstLaunchIntro } from "./FirstLaunchIntro";
import { WelcomeTour } from "./WelcomeTour";
import { useOnboarding } from "./onboardingStore";

describe("first-launch onboarding", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    host.id = "root";
    document.body.append(host);
    root = createRoot(host);
    auth.status = "anonymous";
    useOnboarding.setState({
      introDone: false,
      awaitingAccount: false,
      completed: {},
      steps: {},
    });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.feelElectron;
  });
  const renderTour = async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <WelcomeTour />
        </MemoryRouter>,
      ),
    );
  };
  const click = async (text: string) => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === text,
    );
    expect(button).toBeTruthy();
    await act(async () => button!.click());
  };

  it("greets the computer for four seconds, then reveals account creation after the fade", async () => {
    vi.useFakeTimers();
    window.feelElectron = { getComputerName: async () => "MUSIC-PC" } as never;
    await act(async () => root.render(<FirstLaunchIntro />));
    expect(document.body.textContent).toContain("Hello, MUSIC-PC.");
    expect(document.querySelectorAll(".feel-welcome-dot")).toHaveLength(3);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3999);
    });
    expect(document.body.textContent).toContain("Hello, MUSIC-PC.");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(document.body.textContent).toContain("make you an account");
    expect(useOnboarding.getState().introDone).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(useOnboarding.getState().introDone).toBe(true);
    expect(useOnboarding.getState().awaitingAccount).toBe(true);
    expect(document.querySelector('[role="status"]')).toBeNull();
    expect(host.inert).toBe(false);
  });

  it("waits for sign-in, supports Back, and finishes all seven steps once", async () => {
    useOnboarding.setState({ introDone: true, awaitingAccount: true });
    await renderTour();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    auth.status = "authenticated";
    await renderTour();
    expect(document.getElementById("feel-tour-title")?.textContent).toBe(
      "Home",
    );
    await click("Next");
    expect(document.getElementById("feel-tour-title")?.textContent).toBe(
      "Search",
    );
    await click("Back");
    expect(document.getElementById("feel-tour-title")?.textContent).toBe(
      "Home",
    );
    for (let i = 0; i < 6; i++) await click("Next");
    expect(document.getElementById("feel-tour-title")?.textContent).toBe(
      "You’re all set",
    );
    await click("Let’s go");
    expect(useOnboarding.getState().completed["new-user"]).toBe(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await renderTour();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem("feel_onboarding_v1")!).state.completed[
        "new-user"
      ],
    ).toBe(true);
  });

  it("saves progress, traps keyboard focus, and persists Skip", async () => {
    auth.status = "authenticated";
    useOnboarding.setState({
      introDone: true,
      awaitingAccount: true,
      steps: { "new-user": 3 },
    });
    await renderTour();
    expect(document.getElementById("feel-tour-title")?.textContent).toBe(
      "Playlists",
    );
    const next = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === "Next",
    )!;
    next.focus();
    await act(async () => {
      next.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(document.activeElement?.textContent).toBe("Skip");
    await click("Skip");
    expect(useOnboarding.getState().completed["new-user"]).toBe(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
