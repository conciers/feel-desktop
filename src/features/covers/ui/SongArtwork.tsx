import type { ComponentProps } from "react";
import CoverImage from "./CoverImage";
import { useCustomMedia } from "@/shared/media/customMedia";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
export default function SongArtwork({
  customScope,
  ...props
}: ComponentProps<typeof CoverImage> & { customScope?: "player" | "lyrics" }) {
  const enabled = usePersonalization((s) => s.songArtwork),
    media = useCustomMedia("song-artwork");
  const mode = usePersonalization((s) => s.customModes?.cover || "always");
  if (customScope && enabled && media && (mode !== "no-cover" || !props.src)) {
    const className = `${props.fill ? "absolute inset-0 w-full h-full " : ""}${props.className || ""}`;
    return media.type.startsWith("video/") ? (
      <video
        src={media.url}
        autoPlay
        loop
        muted
        playsInline
        onLoadedData={(e) => props.onLoad?.(e as any)}
        className={className}
        style={props.style}
      />
    ) : (
      <img
        src={media.url}
        onLoad={props.onLoad}
        onLoadStart={props.onLoadStart}
        alt={props.alt || "Song artwork"}
        className={className}
        style={props.style}
        draggable={false}
      />
    );
  }
  return <CoverImage {...props} />;
}
