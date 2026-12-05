import { memo, useState } from "react";
import PageCoverBackdrop from "./PageCoverBackdrop";
import { useActiveBackgroundCover } from "../hooks/useActiveBackgroundCover";
import { useCustomMedia } from "@/shared/media/customMedia";
import { usePersonalization } from "@/features/settings/store/personalizationStore";

export interface DynamicBlurBackgroundProps {
  isDark?: boolean;
}

interface ShownCover {
  src: string | null;
  crossOrigin?: "anonymous";
}

export function DynamicBlurBackground({
  isDark = true,
}: DynamicBlurBackgroundProps) {
  const { cover, pageBackdropOptions } = useActiveBackgroundCover();
  const [shown, setShown] = useState<ShownCover | null>(null);
  const custom = useCustomMedia("theme-background");
  const prefs = usePersonalization();

  if (cover.kind === "ready") {
    if (shown?.src !== cover.src || shown.crossOrigin !== cover.crossOrigin) {
      setShown({ src: cover.src, crossOrigin: cover.crossOrigin });
    }
  } else if (cover.kind === "none" && shown && shown.src !== null) {
    setShown({ src: null });
  }

  if (
    prefs.customBackground &&
    custom &&
    (prefs.customModes?.background !== "no-cover" || cover.kind === "none")
  )
    return (
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {custom.type.startsWith("video/") ? (
          <video
            src={custom.url}
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <img src={custom.url} alt="" className="h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-black/45" />
      </div>
    );
  if (!shown || !prefs.backgroundAnimations) return null;

  return (
    <PageCoverBackdrop
      coverSrc={shown.src}
      coverCrossOrigin={shown.crossOrigin}
      isDark={isDark}
      blur={pageBackdropOptions?.blur}
      dim={pageBackdropOptions?.dim}
    />
  );
}

export default memo(DynamicBlurBackground);
