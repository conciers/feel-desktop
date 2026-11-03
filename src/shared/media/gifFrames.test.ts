import { describe, expect, it } from "vitest";
import { gifFrameCount } from "./gifFrames";
const one = Uint8Array.from(
  Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64",
  ),
);
describe("GIF frame validation", () => {
  it("distinguishes a still GIF from an animation", () => {
    expect(gifFrameCount(one)).toBe(1);
    expect(
      gifFrameCount(
        new Uint8Array([
          ...one.subarray(0, 19),
          ...one.subarray(19, -1),
          ...one.subarray(19, -1),
          0x3b,
        ]),
      ),
    ).toBe(2);
  });
  it("rejects truncated data and JPEG posters", () => {
    expect(() => gifFrameCount(one.subarray(0, -2))).toThrow();
    expect(() => gifFrameCount(new Uint8Array([255, 216, 255]))).toThrow();
  });
});
