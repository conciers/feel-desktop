// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { webcrypto } from "node:crypto";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  preview: "poster",
  blob: null as Blob | null,
  upload: vi.fn(async () => ({ url: "https://feel.test/animated.gif" })),
  convert: vi.fn(async () => "data:image/gif;base64,animated"),
}));
vi.mock("@/features/settings/store/personalizationStore", () => ({
  usePersonalization: (selector: any) =>
    selector({
      discordCustomArtwork: true,
      songArtwork: true,
      songArtworkPreview: state.preview,
    }),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: Object.assign(
    (selector: any) => selector({ user: { id: "owner" } }),
    { getState: () => ({ user: { id: "owner" } }) },
  ),
}));
vi.mock("@/features/player/hooks/usePlayerState", () => ({
  usePlayerState: () => ({
    currentTrack: null,
    status: "idle",
    positionMs: 0,
    durationMs: 0,
  }),
}));
vi.mock("@/features/covers", () => ({ useCoverSrc: () => "album.jpg" }));
vi.mock("@/shared/api", () => ({
  api: { uploadArtwork: state.upload },
  mediaUrl: (url: string) => url,
  toMaxQualityAvatarUrl: (url: string) => url,
}));
vi.mock("@/shared/api/auth-session", () => ({ getAuthSession: () => ({}) }));
vi.mock("@/shared/media/customMedia", () => ({
  useCustomMedia: () =>
    state.blob
      ? { blob: state.blob, type: state.blob.type, url: "blob:preview" }
      : null,
}));
vi.mock("@/shared/media/mediaFiles", () => ({
  isVideoMedia: () => true,
  rpcArtwork: state.convert,
}));
vi.mock("@/shared/ui/Toast", () => ({ showToast: vi.fn() }));
import { useDiscordSync } from "./useDiscordSync";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
function Example() {
  useDiscordSync();
  return null;
}
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.clearAllMocks();
  state.preview = "poster";
  state.blob = new Blob(["A"], { type: "video/mp4" });
});
afterEach(() => vi.unstubAllGlobals());
it("waits for real source changes instead of converting the previous file when a poster changes", async () => {
  const element = document.createElement("div"),
    root = createRoot(element);
  const render = async () =>
    act(async () => {
      root.render(<Example />);
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  try {
    await render();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    expect(state.convert).toHaveBeenCalledTimes(1);
    state.preview = "new poster";
    await render();
    expect(state.convert).toHaveBeenCalledTimes(1);
    const next = new Blob(["B"], { type: "video/mp4" });
    state.blob = next;
    await render();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    expect(state.convert).toHaveBeenCalledTimes(2);
    expect(state.convert).toHaveBeenLastCalledWith(next);
    expect(state.upload).toHaveBeenLastCalledWith(
      "data:image/gif;base64,animated",
    );
  } finally {
    await act(async () => root.unmount());
  }
});
