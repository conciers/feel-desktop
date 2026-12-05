// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  apply: vi.fn(async () => {}),
  clear: vi.fn(async () => {}),
  add: vi.fn(async () => ({
    id: "new",
    name: "new.mp4",
    preview: "data:image/jpeg;base64,AA==",
    type: "video/mp4",
  })),
}));
vi.mock("@/shared/media/customMedia", () => ({
  useCustomMedia: () => null,
  customMedia: vi.fn(),
}));
vi.mock("../../store/customLibrary", () => ({
  CUSTOM_SLOTS: {
    background: "theme-background",
    cover: "song-artwork",
    visualizer: "visualizer",
    cursor: "cursor",
    slider: "slider",
  },
  useCustomLibrary: () => ({ assets: [], remove: vi.fn() }),
  importCustomAsset: mocks.add,
  applyCustomAsset: mocks.apply,
  clearCustomAsset: mocks.clear,
}));
vi.mock("./ThemePresets", () => ({
  ThemePresets: () => <p>Saved custom presets</p>,
}));
import {
  usePersonalization,
  personalizationDefaults,
} from "../../store/personalizationStore";
import { CustomTab } from "./CustomTab";
vi.mock("framer-motion", async () => {
  const React = await import("react");
  const make = (tag: string) =>
    React.forwardRef<HTMLElement, any>(
      (
        { initial, animate, exit, transition, layoutId, children, ...props },
        ref,
      ) => React.createElement(tag, { ...props, ref }, children),
    );
  return {
    AnimatePresence: ({ children }: any) => children,
    motion: { div: make("div"), span: make("span") },
  };
});
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
describe("Custom interface settings", () => {
  let element: HTMLDivElement, root: Root;
  beforeEach(() => {
    localStorage.setItem("feel_locale", "en");
    usePersonalization.setState({
      ...personalizationDefaults,
      customModes: {},
    });
    vi.clearAllMocks();
    element = document.createElement("div");
    document.body.append(element);
    root = createRoot(element);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    element.remove();
  });
  const click = async (name: string) => {
    const button = [...element.querySelectorAll("button")].find(
      (button) =>
        button.getAttribute("aria-label") === name ||
        button.textContent?.trim() === name,
    );
    expect(button).toBeTruthy();
    await act(async () => button!.click());
  };
  it("shows all five cards and keeps mode choices separate per target", async () => {
    await act(async () => root.render(<CustomTab />));
    expect(element.querySelectorAll('[role="tab"]')).toHaveLength(5);
    await click("Cover");
    await click("If no cover");
    expect(usePersonalization.getState().customModes.cover).toBe("no-cover");
    await click("Background");
    expect(
      usePersonalization.getState().customModes.background,
    ).toBeUndefined();
    await click("Presets");
    expect(element.textContent).toContain("Saved custom presets");
  });
  it("imports a file into the selected card and exposes a real default reset", async () => {
    await act(async () => root.render(<CustomTab />));
    await click("Cover");
    const input = element.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["video"], "new.mp4", { type: "video/mp4" });
    Object.defineProperty(input, "files", {
      value: [file],
      configurable: true,
    });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.add).toHaveBeenCalledWith(file);
    expect(mocks.apply).toHaveBeenCalledWith(
      "cover",
      expect.objectContaining({ id: "new" }),
    );
    await click("Default");
    expect(mocks.clear).toHaveBeenCalledWith("cover");
  });
});
