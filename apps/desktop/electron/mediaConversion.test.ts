import { describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => process.cwd() },
  ipcMain: { handle: vi.fn() },
}));
import { convertMedia, MAX_RPC_GIF_BYTES } from "./mediaConversion";
const binary = path.join(
  process.cwd(),
  "node_modules/ffmpeg-static/ffmpeg.exe",
);
describe("native video conversion", () => {
  it.each(["mov", "mkv", "avi", "webm"])(
    "imports a real %s and makes an MP4 and animated RPC GIF",
    async (extension) => {
      const directory = await mkdtemp(
        path.join(os.tmpdir(), "feel-media-test-"),
      );
      try {
        const file = path.join(directory, `sample.${extension}`);
        const result = spawnSync(
          binary,
          [
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc=size=96x64:rate=8:duration=2",
            ...(extension === "webm"
              ? ["-c:v", "libvpx-vp9"]
              : ["-c:v", "mpeg4"]),
            file,
          ],
          { windowsHide: true },
        );
        expect(result.status, String(result.stderr)).toBe(0);
        const original = new Uint8Array(await readFile(file));
        const mp4 = await convertMedia(original, "mp4", binary).catch(
          (error) => {
            throw new Error("MP4 conversion: " + String(error.cause || error));
          },
        );
        expect(Buffer.from(mp4).subarray(4, 8).toString()).toBe("ftyp");
        const gif = await convertMedia(mp4, "gif", binary).catch((error) => {
          throw new Error("GIF conversion: " + String(error.cause || error));
        });
        expect(Buffer.from(gif).subarray(0, 6).toString()).toBe("GIF89a");
        expect(gif.byteLength).toBeLessThan(MAX_RPC_GIF_BYTES);
        const animated = path.join(directory, "animated.gif");
        await writeFile(animated, gif);
        const decoded = spawnSync(
          binary,
          [
            "-v",
            "error",
            "-ignore_loop",
            "1",
            "-i",
            animated,
            "-f",
            "framemd5",
            "-",
          ],
          { windowsHide: true, timeout: 15000, encoding: "utf8" },
        );
        expect(decoded.status, String(decoded.stderr)).toBe(0);
        const hashes = decoded.stdout
          .split("\n")
          .filter((line) => line && !line.startsWith("#"))
          .map((line) => line.split(",").at(-1)?.trim());
        expect(new Set(hashes).size).toBeGreaterThan(1);
        expect(Buffer.from(gif).includes(Buffer.from("NETSCAPE2.0"))).toBe(
          true,
        );
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
    30000,
  );
  it("rejects empty input and unknown output formats", async () => {
    await expect(
      convertMedia(new Uint8Array(), "mp4", binary),
    ).rejects.toThrow();
    await expect(
      convertMedia(new Uint8Array([1]), "exe" as any, binary),
    ).rejects.toThrow();
  });
  it("fills portrait artwork without black bars at either side",async()=>{
    const directory=await mkdtemp(path.join(os.tmpdir(),"feel-gif-crop-"));
    try {
      const input=path.join(directory,"portrait.mp4"),output=path.join(directory,"portrait.gif");
      const fixture=spawnSync(binary,["-v","error","-y","-f","lavfi","-i","color=c=red:s=64x128:r=8:d=1","-c:v","mpeg4",input],{windowsHide:true});
      expect(fixture.status,String(fixture.stderr)).toBe(0);
      const gif=await convertMedia(new Uint8Array(await readFile(input)),"gif",binary);await writeFile(output,gif);
      const decoded=spawnSync(binary,["-v","error","-ignore_loop","1","-i",output,"-frames:v","1","-f","rawvideo","-pix_fmt","rgb24","-"],{windowsHide:true,timeout:15000,maxBuffer:1024*1024});
      expect(decoded.status,String(decoded.stderr)).toBe(0);
      const pixels=decoded.stdout;
      for(const offset of [0,pixels.length-3]){expect(pixels[offset]).toBeGreaterThan(200);expect(pixels[offset+1]).toBeLessThan(30);expect(pixels[offset+2]).toBeLessThan(30);}
    } finally {await rm(directory,{recursive:true,force:true});}
  },30000);
});
