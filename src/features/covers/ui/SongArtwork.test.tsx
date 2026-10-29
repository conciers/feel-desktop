import { afterEach, describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("./CoverImage", () => ({
  default: ({ src }: { src: string }) => <img data-original src={src} />,
}));
vi.mock("@/shared/media/customMedia", () => ({
  useCustomMedia: () => ({ url: "blob:custom-art", type: "image/png" }),
}));
vi.mock("@/features/settings/store/personalizationStore", () => ({
  usePersonalization: (select: any) => select({ songArtwork: true }),
}));
import SongArtwork from "./SongArtwork";
describe("custom song artwork boundary", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  afterEach(async () => {
    await act(async () => root.render(null));
  });
  it("keeps original cover when rendered by a catalog or Home card", async () => {
    await act(async () =>
      root.render(<SongArtwork src="https://covers.test/original.jpg" />),
    );
    expect(host.querySelector("[data-original]")?.getAttribute("src")).toBe(
      "https://covers.test/original.jpg",
    );
  });
  it("uses local custom artwork only with explicit player scope", async () => {
    await act(async () =>
      root.render(
        <SongArtwork
          customScope="player"
          src="https://covers.test/original.jpg"
        />,
      ),
    );
    expect(host.querySelector("img")?.getAttribute("src")).toBe(
      "blob:custom-art",
    );
  });
});
