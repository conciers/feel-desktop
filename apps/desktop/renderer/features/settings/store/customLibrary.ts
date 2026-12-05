import { create } from "zustand";
import { persist } from "zustand/middleware";
import { customMedia } from "@/shared/media/customMedia";
import { prepareMedia } from "@/shared/media/mediaFiles";
import { artworkPreview } from "../ui/tabs/SongArtworkControls";
import { usePersonalization } from "./personalizationStore";
export const CUSTOM_SLOTS = {
  background: "theme-background",
  cover: "song-artwork",
  visualizer: "custom-visualizer",
  cursor: "custom-cursor",
  slider: "custom-slider",
} as const;
export type CustomTarget = keyof typeof CUSTOM_SLOTS;
export type CustomAsset = {
  id: string;
  name: string;
  preview: string;
  type: string;
};
export const useCustomLibrary = create<{
  assets: CustomAsset[];
  add: (asset: CustomAsset) => void;
  remove: (id: string) => void;
}>()(
  persist(
    (set) => ({
      assets: [],
      add: (asset) => set((state) => ({ assets: [asset, ...state.assets] })),
      remove: (id) =>
        set((state) => ({
          assets: state.assets.filter((asset) => asset.id !== id),
        })),
    }),
    { name: "feel_custom_library_v1" },
  ),
);
export async function importCustomAsset(file: File) {
  if (useCustomLibrary.getState().assets.length >= 30)
    throw new Error("Remove an item before adding more to your library.");
  const ready = await prepareMedia(file),
    preview = await artworkPreview(ready),
    id = crypto.randomUUID();
  // Store a normalized Blob: applying a library item must not transcode it again.
  await customMedia(
    `custom-library:${id}`,
    new Blob([ready], { type: ready.type }),
  );
  const asset = { id, name: file.name, preview, type: ready.type };
  useCustomLibrary.getState().add(asset);
  return asset;
}
export async function applyCustomAsset(
  target: CustomTarget,
  asset: CustomAsset,
) {
  const blob = await customMedia(`custom-library:${asset.id}`);
  if (!blob) throw new Error("This library file is missing. Import it again.");
  await customMedia(CUSTOM_SLOTS[target], blob);
  const prefs = usePersonalization.getState();
  const patch = {
    customSelected: { ...prefs.customSelected, [target]: asset.id },
  };
  if (target === "background")
    prefs.patch({
      ...patch,
      customBackground: true,
      backgroundAnimations: false,
    });
  if (target === "cover")
    prefs.patch({
      ...patch,
      songArtwork: true,
      songArtworkPreview: asset.preview,
    });
  if (target === "visualizer")
    prefs.patch({ ...patch, customVisualizer: true });
  if (target === "cursor") {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not create cursor."));
      img.src = asset.preview;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing unavailable.");
    ctx.drawImage(image, 0, 0, 32, 32);
    prefs.patch({
      ...patch,
      customCursor: true,
      customCursorImage: canvas.toDataURL("image/png"),
    });
  }
  if (target === "slider")
    prefs.patch({
      ...patch,
      customSlider: true,
      customSliderImage: asset.preview,
    });
  window.dispatchEvent(new Event("feel:custom-media"));
}
export async function clearCustomAsset(target: CustomTarget) {
  await customMedia(CUSTOM_SLOTS[target], null);
  const prefs = usePersonalization.getState(),
    selected = { ...prefs.customSelected };
  delete selected[target];
  prefs.patch({
    customSelected: selected,
    ...(target === "background"
      ? { customBackground: false }
      : target === "cover"
        ? { songArtwork: false, songArtworkPreview: "" }
        : target === "visualizer"
          ? { customVisualizer: false }
          : target === "cursor"
            ? { customCursor: false, customCursorImage: "" }
            : { customSlider: false, customSliderImage: "" }),
  });
  window.dispatchEvent(new Event("feel:custom-media"));
}
