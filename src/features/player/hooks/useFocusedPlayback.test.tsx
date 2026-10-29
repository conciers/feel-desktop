import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useFocusedPlayback } from "./useFocusedPlayback";
import { usePlayerStore } from "../store/playerStore";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
function Test() {
  useFocusedPlayback();
  return null;
}
describe("only when focused", () => {
  let host: HTMLDivElement,
    root: Root,
    focus: (value: boolean) => void,
    dispatch: any;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    dispatch = vi.fn();
    usePersonalization.setState({ onlyWhenFocused: true });
    usePlayerStore.setState({
      status: "playing",
      currentTrack: { id: "track-1" } as any,
      dispatch,
    });
    window.feelElectron = {
      onWindowFocusChange: (callback: any) => {
        focus = callback;
        return () => {};
      },
      setDesktopPreferences: vi.fn(),
    } as any;
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    delete window.feelElectron;
    usePersonalization.setState({ onlyWhenFocused: false });
  });
  it("pauses on blur and resumes only the same track it paused", async () => {
    await act(async () => root.render(<Test />));
    focus(false);
    expect(dispatch).toHaveBeenCalledWith({ type: "PAUSE_REQUESTED" });
    usePlayerStore.setState({ status: "paused" });
    focus(true);
    expect(dispatch).toHaveBeenLastCalledWith({ type: "RESUME_REQUESTED" });
  });
  it("leaves a manually paused song paused when focus returns", async () => {
    usePlayerStore.setState({ status: "paused" });
    await act(async () => root.render(<Test />));
    focus(false);
    focus(true);
    expect(dispatch).not.toHaveBeenCalled();
  });
  it("does not resume a different track", async () => {
    await act(async () => root.render(<Test />));
    focus(false);
    dispatch.mockClear();
    usePlayerStore.setState({
      status: "paused",
      currentTrack: { id: "track-2" } as any,
    });
    focus(true);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
