import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  media: null as null | { type: string; url: string },
}));
vi.mock("@/shared/media/customMedia", () => ({
  useCustomMedia: () => state.media,
}));
import { ProfileBanner } from "./ProfileBanner";
it("shows no placeholder or stale animation without a banner, and preserves GIF/MP4 playback", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    state.media = { type: "video/mp4", url: "blob:video" };
    act(() => root.render(<ProfileBanner userId="test" />));
    expect(host.children.length).toBe(0);
    act(() =>
      root.render(
        <ProfileBanner
          userId="test"
          preview="data:image/jpeg;base64,preview"
        />,
      ),
    );
    const video = host.querySelector("video")!;
    expect(video.src).toBe("blob:video");
    expect(video.muted && video.loop && video.autoplay).toBe(true);
    state.media = { type: "image/gif", url: "blob:animated-gif" };
    act(() => root.render(<ProfileBanner userId="test" preview="poster" />));
    expect(host.querySelector("img")?.src).toBe("blob:animated-gif");
    state.media = null;
    act(() =>
      root.render(
        <ProfileBanner
          userId="test"
          preview="https://example.com/banner.jpg"
        />,
      ),
    );
    expect(host.querySelector("img")?.src).toBe(
      "https://example.com/banner.jpg",
    );
  } finally {
    act(() => root.unmount());
    state.media = null;
  }
});
