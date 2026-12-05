// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  updatePlaylist: vi.fn(async (_id: string, data: { isPublic: boolean }) => ({
    isPublic: data.isPublic,
  })),
  notify: vi.fn(),
}));
vi.mock("@/shared/api", () => ({
  api: { updatePlaylist: state.updatePlaylist },
  toClientTrack: (v: unknown) => v,
}));
vi.mock("@/features/library/hooks/usePlaylists", () => ({
  notifyLibraryChanged: state.notify,
}));
vi.mock("@/features/player/engine/playerEngine", () => ({ playerEngine: {} }));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: () => null,
}));
vi.mock("@/shared/ui/Toast", () => ({ showToast: vi.fn() }));
vi.mock("@/shared/ui/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("@/shared/ui/Dialog", () => ({ default: () => null }));
vi.mock("./social", () => ({ socialRequest: vi.fn() }));
import { PlaylistPrivacy, PlaylistEmbed, useMessages } from "./DirectMessages";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
describe("playlist sharing controls", () => {
  let container: HTMLDivElement, root: Root;
  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    vi.clearAllMocks();
    useMessages.setState({ peer: null, shareId: null, previewId: null });
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });
  it("private playlists disable sharing until a successful public update", async () => {
    act(() => root.render(<PlaylistPrivacy id="p1" isPublic={false} />));
    const share = () =>
      Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Share"),
      )!;
    expect(share().disabled).toBe(true);
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Playlist visibility"]')!
        .click(),
    );
    expect(state.updatePlaylist).toHaveBeenCalledWith("p1", { isPublic: true });
    expect(share().disabled).toBe(false);
    act(() => share().click());
    expect(useMessages.getState().shareId).toBe("p1");
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Playlist visibility"]')!
        .click(),
    );
    expect(share().disabled).toBe(true);
  });
  it("an unavailable embed hides its old metadata and cannot be opened", () => {
    act(() =>
      root.render(
        <PlaylistEmbed
          playlist={{ id: "p", unavailable: true, title: "Old private title" }}
        />,
      ),
    );
    expect(container.textContent).not.toContain("Old private title");
    expect(container.textContent).toContain("private or no longer available");
    expect(container.querySelector("button")).toBeNull();
  });
});
