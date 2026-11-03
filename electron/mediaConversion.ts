import { app, ipcMain, type WebContents } from "electron";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
export const MAX_RPC_GIF_BYTES = 175_000;
export function conversionArguments(
  input: string,
  output: string,
  format: "mp4" | "gif",
  pass = 0,
) {
  const common = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-y",
    "-protocol_whitelist",
    "file,pipe",
    "-i",
    input,
    "-an",
    "-sn",
    "-dn",
    "-threads",
    "2",
  ];
  if (format === "mp4")
    return [
      ...common,
      "-map",
      "0:v:0",
      "-vf",
      "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "24",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-fs",
      String(MAX_MEDIA_BYTES),
      output,
    ];
  const [width, fps, seconds] = [
    [256, 10, 12],
    [192, 8, 10],
    [128, 6, 8],
    [96, 4, 6],
  ][pass];
  return [
    ...common,
    "-t",
    String(seconds),
    "-filter_complex",
    `[0:v:0]fps=${fps},scale=${width}:${width}:force_original_aspect_ratio=decrease,pad=${width}:${width}:(ow-iw)/2:(oh-ih)/2,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3[v]`,
    "-map",
    "[v]",
    "-loop",
    "0",
    output,
  ];
}

async function run(executable: string, args: string[]) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(executable, args, {
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let error = "";
    child.stderr.on("data", (chunk) => {
      if (error.length < 2000) error += String(chunk);
    });
    const timeout = setTimeout(() => {
      child.kill();
      reject(
        new Error("Video conversion took too long. Choose a shorter video."),
      );
    }, 120000);
    child.on("error", () => {
      clearTimeout(timeout);
      reject(
        new Error(
          "Video conversion is unavailable. Install the latest Feel desktop app.",
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      code === 0
        ? resolve()
        : reject(
            new Error(
              "This video could not be decoded. It may be damaged, protected, or use an unsupported codec.",
              { cause: error },
            ),
          );
    });
  });
}

export async function convertMedia(
  bytes: Uint8Array,
  format: "mp4" | "gif",
  executable?: string,
) {
  if (
    !(bytes instanceof Uint8Array) ||
    !bytes.byteLength ||
    bytes.byteLength > MAX_MEDIA_BYTES ||
    !["mp4", "gif"].includes(format)
  )
    throw new Error("Choose a video under 100 MB.");
  const directory = await mkdtemp(path.join(os.tmpdir(), "feel-media-"));
  try {
    const input = path.join(directory, "input"),
      output = path.join(directory, `output.${format}`);
    await writeFile(input, bytes);
    const binary =
      executable ||
      (app.isPackaged
        ? path.join(
            process.resourcesPath,
            "media-tools",
            process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg",
          )
        : path.join(
            app.getAppPath(),
            "node_modules",
            "ffmpeg-static",
            process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg",
          ));
    for (let pass = 0; pass < (format === "gif" ? 4 : 1); pass++) {
      await run(binary, conversionArguments(input, output, format, pass));
      const size = (await stat(output)).size;
      if (
        size > 0 &&
        size < (format === "gif" ? MAX_RPC_GIF_BYTES : MAX_MEDIA_BYTES)
      )
        return new Uint8Array(await readFile(output));
    }
    throw new Error(
      "Converted artwork is too large. Choose a shorter or smaller video.",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function registerMediaConversion(
  getMain: () => WebContents | undefined,
) {
  let busy = false;
  ipcMain.handle(
    "media:convert",
    async (event, request: { bytes: Uint8Array; format: "mp4" | "gif" }) => {
      if (event.sender !== getMain()) throw new Error("Invalid sender");
      if (busy)
        throw new Error("Another video is being processed. Try again shortly.");
      busy = true;
      try {
        return await convertMedia(request?.bytes, request?.format);
      } finally {
        busy = false;
      }
    },
  );
}
