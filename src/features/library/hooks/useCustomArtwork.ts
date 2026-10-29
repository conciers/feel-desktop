import { useEffect, useState } from "react";
import { media } from "../ui/PlaylistArtwork";
export function useCustomArtwork(key: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let live = true,
      current = "";
    const load = async () => {
      const stored = await media(key);
      const blob =
        stored &&
        ["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(
          stored.type,
        )
          ? stored
          : undefined;
      if (!live) return;
      let image: Blob | undefined = blob;
      if (blob?.type.startsWith("video/")) {
        const src = URL.createObjectURL(blob);
        try {
          image = await new Promise<Blob | undefined>((resolve) => {
            const video = document.createElement("video");
            video.muted = true;
            video.preload = "auto";
            video.onloadeddata = () => {
              const canvas = document.createElement("canvas");
              canvas.width = 128;
              canvas.height = 128;
              canvas.getContext("2d")?.drawImage(video, 0, 0, 128, 128);
              canvas.toBlob(
                (value) => resolve(value || undefined),
                "image/jpeg",
                0.8,
              );
            };
            video.onerror = () => resolve(undefined);
            video.src = src;
          });
        } finally {
          URL.revokeObjectURL(src);
        }
      }
      if (!live) return;
      if (current) URL.revokeObjectURL(current);
      current = image ? URL.createObjectURL(image) : "";
      setUrl(current || undefined);
    };
    void load().catch(() => {});
    window.addEventListener("feel:artwork", load);
    return () => {
      live = false;
      window.removeEventListener("feel:artwork", load);
      if (current) URL.revokeObjectURL(current);
    };
  }, [key]);
  return url;
}
