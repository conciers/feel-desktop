import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useRef, useState } from "react";
import { customMedia, useCustomMedia } from "@/shared/media/customMedia";
import { MEDIA_FILE_ACCEPT, prepareMedia } from "@/shared/media/mediaFiles";
import { usePersonalization } from "../../store/personalizationStore";
export async function artworkPreview(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  let media: HTMLImageElement | HTMLVideoElement;
  try {
    media = await new Promise((resolve, reject) => {
      if (file.type.startsWith("video/")) {
        const video = document.createElement("video");
        video.muted = true;
        video.preload = "auto";
        video.onloadeddata = () => resolve(video);
        video.onerror = () => reject(new Error("Could not read video."));
        video.src = url;
      } else {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Could not read image."));
        image.src = url;
      }
    });
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing unavailable.");
    ctx.drawImage(media, 0, 0, 256, 256);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function SongArtworkControls() {
  const uiLabel = useUiLabel();

  const media = useCustomMedia("song-artwork");
  const prefs = usePersonalization(),
    input = useRef<HTMLInputElement>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section
      id="settings-song-artwork"
      className="rounded-[20px] border border-white/[0.07] bg-white/[0.035] p-5 space-y-4"
    >
      <h3 className="m-0">
        <UiText id="7e58996af733" />
      </h3>
      <p className="text-xs text-text-secondary m-0 leading-relaxed">
        <UiText id="18c20653e252" />
      </p>
      <input
        ref={input}
        hidden
        type="file"
        accept={MEDIA_FILE_ACCEPT}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 100 * 1024 * 1024) {
            setMessage("Choose a file under 100 MB.");
            return;
          }
          setBusy(true);
          try {
            const ready = await prepareMedia(file);
            const image = await artworkPreview(ready);
            await customMedia("song-artwork", ready);
            prefs.patch({ songArtwork: true, songArtworkPreview: image });
            window.dispatchEvent(new Event("feel:custom-media"));
            setMessage("Artwork applied to lyrics and the active player.");
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : "Could not save artwork. Choose an image or video under 100 MB.",
            );
          } finally {
            setBusy(false);
          }
        }}
      />
      <div className="group relative w-40 h-40 rounded-2xl overflow-hidden border border-white/10 bg-bg-panel">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          aria-label={
            media || prefs.songArtworkPreview
              ? "Change song artwork"
              : "Choose song artwork"
          }
          className="absolute inset-0 w-full h-full border-0 bg-transparent text-text-secondary cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-text-primary"
        >
          {media?.type.startsWith("video/") ? (
            <video
              src={media.url}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : media || prefs.songArtworkPreview ? (
            <img
              src={media?.url || prefs.songArtworkPreview}
              alt={uiLabel("Custom song artwork")}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="flex flex-col gap-2 items-center">
              <span className="text-3xl font-light">+</span>
              <span className="text-xs">
                <UiText id="ff5cadb3f733" />
              </span>
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-black/60 text-white text-xs">
              <UiText id="56a2285c5b11" />
            </span>
          )}
        </button>
        {(media || prefs.songArtworkPreview) && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              try {
                await customMedia("song-artwork", null);
                prefs.patch({ songArtwork: false, songArtworkPreview: "" });
                window.dispatchEvent(new Event("feel:custom-media"));
              } catch {
                setMessage("Could not remove artwork.");
              }
            }}
            className="absolute z-10 bottom-3 left-3 right-3 rounded-xl border border-white/15 bg-black/65 backdrop-blur-xl text-white text-xs py-2 cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity disabled:opacity-40 [@media(hover:none)]:opacity-100"
          >
            <UiText id="e963907dac5c" />
          </button>
        )}
      </div>
      <p role="status" className="text-xs text-text-secondary empty:hidden">
        {message}
      </p>
    </section>
  );
}
