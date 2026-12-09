import { useEffect } from "react";
import appIcon from "@/assets/feel-app-icon.png";

interface IconLayout {
  canvas: number;
}

const STANDARD_ICON: IconLayout = { canvas: 512 };
const MAC_DOCK_ICON: IconLayout = { canvas: 1024 };

function loadAppIcon(): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load Feel app icon"));
    img.src = appIcon;
  });
}

async function renderIconDataUrl(layout: IconLayout): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = layout.canvas;
  canvas.height = layout.canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // The supplied artwork already includes its glass tile and transparent edges.
  // Draw it without a theme background or color inversion so every platform
  // receives the same Feel icon.
  const img = await loadAppIcon();
  ctx.drawImage(img, 0, 0, layout.canvas, layout.canvas);
  return canvas.toDataURL("image/png");
}

export function useAppIconSync() {
  useEffect(() => {
    let active = true;
    const layout =
      window.feelElectron?.platform === "darwin" ? MAC_DOCK_ICON : STANDARD_ICON;

    void renderIconDataUrl(layout).then((dataUrl) => {
      if (!active || !dataUrl) return;

      if (window.feelElectron?.setAppIcon) {
        window.feelElectron.setAppIcon(dataUrl, { isDefault: true });
      }

      let favicon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!favicon) {
        favicon = document.createElement("link");
        favicon.rel = "icon";
        document.head.appendChild(favicon);
      }
      favicon.href = dataUrl;
    });

    return () => {
      active = false;
    };
  }, []);
}
