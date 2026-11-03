import { gifFrameCount } from "./gifFrames";
export const VIDEO_EXTENSIONS = [
  "mp4",
  "mov",
  "m4v",
  "mkv",
  "webm",
  "avi",
  "wmv",
  "flv",
  "mpeg",
  "mpg",
  "mpe",
  "m2v",
  "m2ts",
  "mts",
  "ts",
  "vob",
  "ogv",
  "ogg",
  "3gp",
  "3g2",
  "hevc",
  "h264",
  "h265",
  "av1",
  "asf",
  "divx",
  "mxf",
  "f4v",
];
export const MEDIA_FILE_ACCEPT = `image/png,image/jpeg,image/gif,video/*,${VIDEO_EXTENSIONS.map((ext) => `.${ext}`).join(",")}`;
export function isVideoMedia(file: Blob): boolean {
  return (
    file.type.startsWith("video/") ||
    ("name" in file &&
      typeof file.name === "string" &&
      VIDEO_EXTENSIONS.includes(
        file.name.split(".").pop()?.toLowerCase() || "",
      ))
  );
}
export function isSupportedMedia(file: Blob) {
  return (
    ["image/png", "image/jpeg", "image/gif"].includes(file.type) ||
    isVideoMedia(file)
  );
}
const converted = new WeakSet<Blob>();
const pending = new WeakMap<Blob, Promise<File>>();
let conversionTail: Promise<unknown> = Promise.resolve();
function convertQueued(bytes: Uint8Array, format: "mp4" | "gif") {
  const convert = window.feelElectron?.convertMedia;
  if (!convert)
    throw new Error(
      "Video conversion needs the latest Feel desktop installer.",
    );
  const request = conversionTail.then(() => convert(bytes, format));
  conversionTail = request.catch(() => {});
  return request;
}
export async function prepareMedia(file: File): Promise<File> {
  if (!isSupportedMedia(file))
    throw new Error("Choose a PNG, JPEG, GIF, or video file.");
  if (file.size > 100 * 1024 * 1024)
    throw new Error("Choose a file under 100 MB.");
  if (!isVideoMedia(file) || converted.has(file)) return file;
  let request = pending.get(file);
  if (!request) {
    request = (async () => {
      const convert = window.feelElectron?.convertMedia;
      if (!convert)
        throw new Error(
          "Video import needs the latest Feel desktop installer.",
        );
      const bytes = await convertQueued(
        new Uint8Array(await file.arrayBuffer()),
        "mp4",
      );
      const result = new File(
        [new Uint8Array(bytes)],
        file.name.replace(/\.[^.]*$/, "") + ".mp4",
        { type: "video/mp4" },
      );
      converted.add(result);
      return result;
    })();
    pending.set(file, request);
    void request.catch(() => pending.delete(file));
  }
  return request;
}
export async function rpcArtwork(file: Blob): Promise<string> {
  let image = file;
  if (isVideoMedia(file) || file.type === "image/gif") {
    const convert = window.feelElectron?.convertMedia;
    if (!convert)
      throw new Error(
        "Animated Discord artwork needs the latest Feel desktop installer.",
      );
    const bytes = await convertQueued(
      new Uint8Array(await file.arrayBuffer()),
      "gif",
    );
    if (gifFrameCount(new Uint8Array(bytes)) < 2)
      throw new Error(
        "The converted GIF has only one frame. Choose an animated video or GIF.",
      );
    image = new Blob([new Uint8Array(bytes)], { type: "image/gif" });
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read Discord artwork."));
    reader.readAsDataURL(image);
  });
}
