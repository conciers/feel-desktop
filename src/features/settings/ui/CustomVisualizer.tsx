import { useCustomMedia } from "@/shared/media/customMedia";
import { usePersonalization } from "../store/personalizationStore";
export function CustomVisualizer({ hasCover }: { hasCover: boolean }) {
  const media = useCustomMedia("custom-visualizer"),
    enabled = usePersonalization((s) => s.customVisualizer),
    mode = usePersonalization((s) => s.customModes?.visualizer);
  if (!media || !enabled || (mode === "no-cover" && hasCover)) return null;
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {media.type.startsWith("video/") ? (
        <video
          src={media.url}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover"
        />
      ) : (
        <img src={media.url} alt="" className="w-full h-full object-cover" />
      )}
    </div>
  );
}
