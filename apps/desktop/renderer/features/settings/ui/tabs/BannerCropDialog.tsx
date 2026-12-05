import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useRef, useState } from "react";
import Dialog from "@/shared/ui/Dialog";
import { FlatRange } from "@/shared/ui/FlatRange";
type BannerProps = {
  file: File;
  onSave: (image: string, animation?: File) => Promise<void>;
  onClose: () => void;
};
export function BannerCropDialog(props: BannerProps) {
  return props.file.type === "image/gif" || props.file.type === "video/mp4" ? (
    <AnimatedBannerDialog {...props} />
  ) : (
    <StaticBannerCropDialog {...props} />
  );
}
function AnimatedBannerDialog({ file, onSave, onClose }: BannerProps) {
  const uiLabel = useUiLabel();

  const [url, setUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const media = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  useEffect(() => {
    if (file.size > 100 * 1024 * 1024) {
      setError("Choose a GIF or MP4 under 100 MB.");
      return;
    }
    const value = URL.createObjectURL(file);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [file]);
  return (
    <Dialog
      open
      maxWidth={680}
      zIndex={200}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <div className="p-6 space-y-5">
        <h2 className="text-xl font-semibold m-0">
          <UiText id="e2ded837348c" />
        </h2>
        <div className="aspect-[3/1] rounded-xl overflow-hidden bg-black/20">
          {url &&
            (file.type === "video/mp4" ? (
              <video
                ref={(node) => {
                  media.current = node;
                }}
                src={url}
                autoPlay
                loop
                muted
                playsInline
                onLoadedData={() => setReady(true)}
                onError={() => setError("Could not open this MP4 video.")}
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                ref={(node) => {
                  media.current = node;
                }}
                src={url}
                alt={uiLabel("Animated banner preview")}
                onLoad={() => setReady(true)}
                onError={() => setError("Could not open this GIF.")}
                className="h-full w-full object-cover"
              />
            ))}
        </div>
        <p className="text-xs text-text-secondary">
          <UiText id="86dfc4e65b71" />
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl bg-bg-panel px-4 py-2"
          >
            <UiText id="77dfd2135f4d" />
          </button>
          <button
            type="button"
            disabled={!ready || busy}
            className="rounded-xl bg-text-primary text-bg-primary px-4 py-2 disabled:opacity-40"
            onClick={async () => {
              if (!media.current) return;
              setBusy(true);
              try {
                const element = media.current;
                const width =
                  element instanceof HTMLVideoElement
                    ? element.videoWidth
                    : element.naturalWidth;
                const height =
                  element instanceof HTMLVideoElement
                    ? element.videoHeight
                    : element.naturalHeight;
                const canvas = document.createElement("canvas");
                canvas.width = 640;
                canvas.height = 213;
                const ctx = canvas.getContext("2d");
                if (!ctx || !width || !height) throw new Error("Invalid media");
                const scale = Math.max(
                  canvas.width / width,
                  canvas.height / height,
                );
                ctx.drawImage(
                  element,
                  (canvas.width - width * scale) / 2,
                  (canvas.height - height * scale) / 2,
                  width * scale,
                  height * scale,
                );
                let quality = 0.8,
                  preview = canvas.toDataURL("image/jpeg", quality);
                while (preview.length > 130000 && quality > 0.2) {
                  quality -= 0.1;
                  preview = canvas.toDataURL("image/jpeg", quality);
                }
                if (preview.length > 130000)
                  throw new Error("Preview too large");
                await onSave(preview, file);
                onClose();
              } catch {
                setError("Could not save this banner. Try a smaller file.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? uiLabel("Saving…") : uiLabel("Use banner")}
          </button>
        </div>
        <p role="status" className="text-xs text-text-secondary empty:hidden">
          {error}
        </p>
      </div>
    </Dialog>
  );
}
function StaticBannerCropDialog({
  file,
  onSave,
  onClose,
}: {
  file: File;
  onSave: (image: string) => Promise<void>;
  onClose: () => void;
}) {
  const uiLabel = useUiLabel();

  const canvas = useRef<HTMLCanvasElement>(null),
    image = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1),
    [rotation, setRotation] = useState(0),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (
      !["image/png", "image/jpeg", "image/gif"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("Choose a PNG, JPEG or GIF under 10 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    let live = true;
    img.onload = () => {
      if (live) {
        image.current = img;
        setReady(true);
      }
    };
    img.onerror = () => setError("Could not open this image.");
    img.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  useEffect(() => {
    const c = canvas.current,
      img = image.current;
    if (!c || !img || !ready) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const quarter = rotation % 180 !== 0;
    const scale =
      Math.max(
        c.width / (quarter ? img.height : img.width),
        c.height / (quarter ? img.width : img.height),
      ) * zoom;
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }, [zoom, rotation, ready]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      maxWidth={680}
      zIndex={200}
    >
      <div className="p-6 space-y-5">
        <h2 className="text-xl font-semibold m-0">
          <UiText id="9540a6eae0bc" />
        </h2>
        <canvas
          ref={canvas}
          width={960}
          height={320}
          className="w-full rounded-xl bg-black/30"
        />
        <label className="flex items-center gap-4 text-sm">
          <UiText id="9b3cbed5c490" />
          <FlatRange
            aria-label={uiLabel("Banner zoom")}
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <div className="flex justify-between gap-3">
          <button
            type="button"
            className="rounded-xl bg-bg-panel border border-border-primary px-4 py-2"
            onClick={() => setRotation((r) => (r + 90) % 360)}
          >
            <UiText id="eaa1ae650af5" />
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="rounded-xl bg-bg-panel px-4 py-2"
              onClick={onClose}
            >
              <UiText id="77dfd2135f4d" />
            </button>
            <button
              type="button"
              disabled={!ready || busy}
              className="rounded-xl bg-text-primary text-bg-primary px-4 py-2 disabled:opacity-40"
              onClick={async () => {
                if (!canvas.current) return;
                setBusy(true);
                try {
                  await onSave(canvas.current.toDataURL("image/jpeg", 0.88));
                  onClose();
                } catch {
                  setError("Could not save banner. Try again.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? uiLabel("Saving…") : uiLabel("Use banner")}
            </button>
          </div>
        </div>
        <p role="status" className="text-sm text-text-secondary">
          {error}
        </p>
      </div>
    </Dialog>
  );
}
