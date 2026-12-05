// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MEDIA_FILE_ACCEPT,
  isVideoMedia,
  prepareMedia,
  rpcArtwork,
} from "./mediaFiles";
const one = Uint8Array.from(
  atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"),
  (c) => c.charCodeAt(0),
);
const animated = new Uint8Array([
  ...one.subarray(0, 19),
  ...one.subarray(19, -1),
  ...one.subarray(19, -1),
  0x3b,
]);
afterEach(() => {
  delete window.feelElectron;
});
describe("custom media imports", () => {
  it.each(["mov", "mkv", "avi", "webm", "wmv", "3gp", "mxf"])(
    "recognizes %s even without a MIME type",
    (ext) => {
      expect(
        isVideoMedia(new File(["video"], `clip.${ext.toUpperCase()}`)),
      ).toBe(true);
      expect(MEDIA_FILE_ACCEPT).toContain(`.${ext}`);
    },
  );
  it("converts a video once to playable MP4 and preserves the converted file", async () => {
    const convertMedia = vi.fn(
      async (_bytes: Uint8Array, _format: "mp4" | "gif") =>
        new Uint8Array([1, 2, 3]),
    );
    window.feelElectron = { convertMedia } as any;
    const original = new File(["video"], "clip.mov", {
      type: "video/quicktime",
    });
    const ready = await prepareMedia(original);
    expect(ready.type).toBe("video/mp4");
    expect(ready.name).toBe("clip.mp4");
    expect(await prepareMedia(ready)).toBe(ready);
    expect(await prepareMedia(original)).toBe(ready);
    expect(convertMedia).toHaveBeenCalledTimes(1);
    expect(convertMedia.mock.calls[0][1]).toBe("mp4");
  });
  it("converts RPC video to GIF and never uploads MP4", async () => {
    const convertMedia = vi.fn(
      async (_bytes: Uint8Array, _format: "mp4" | "gif") => animated,
    );
    window.feelElectron = { convertMedia } as any;
    const encoded = await rpcArtwork(
      new File(["video"], "clip.mp4", { type: "video/mp4" }),
    );
    expect(convertMedia.mock.calls[0][1]).toBe("gif");
    expect(encoded).toMatch(/^data:image\/gif;base64,/);
  });
  it("reports an outdated desktop rather than saving an unplayable video", async () => {
    await expect(prepareMedia(new File(["video"], "clip.avi"))).rejects.toThrow(
      "latest Feel desktop",
    );
  });
  it("rejects a still image returned by a supposed GIF conversion", async () => {
    window.feelElectron = { convertMedia: vi.fn(async () => one) } as any;
    await expect(
      rpcArtwork(new Blob(["video"], { type: "video/mp4" })),
    ).rejects.toThrow("only one frame");
  });
  it("queues video and GIF conversions so the native converter is never busy twice", async () => {
    let active = 0,
      maximum = 0;
    window.feelElectron = {
      convertMedia: vi.fn(async (_bytes: Uint8Array, format: string) => {
        active++;
        maximum = Math.max(active, maximum);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
        return format === "gif" ? animated : new Uint8Array([1, 2]);
      }),
    } as any;
    await Promise.all([
      prepareMedia(new File(["video"], "new.mov")),
      rpcArtwork(new Blob(["video"], { type: "video/mp4" })),
    ]);
    expect(maximum).toBe(1);
  });
});
