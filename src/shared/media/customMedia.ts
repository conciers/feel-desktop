import { useEffect, useState } from "react";
export async function customMedia(
  key: string,
  value?: Blob | null,
): Promise<Blob | undefined> {
  if (
    value &&
    !["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(value.type)
  )
    throw new Error("Choose a PNG, JPEG, GIF or MP4 file.");
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("feel-custom-media", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assets");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "assets",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("assets");
      const request =
        value === undefined
          ? store.get(key)
          : value === null
            ? store.delete(key)
            : store.put(value, key);
      tx.oncomplete = () => resolve(value ?? request.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export function useCustomMedia(key: string) {
  const [media, setMedia] = useState<{ url: string; type: string } | null>(
    null,
  );
  useEffect(() => {
    let live = true,
      current = "";
    const load = async () => {
      const stored = await customMedia(key);
      const blob =
        stored &&
        ["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(
          stored.type,
        )
          ? stored
          : undefined;
      if (!live) return;
      if (current) URL.revokeObjectURL(current);
      current = blob ? URL.createObjectURL(blob) : "";
      setMedia(blob ? { url: current, type: blob.type } : null);
    };
    void load().catch(() => {});
    window.addEventListener("feel:custom-media", load);
    const sync = (e: StorageEvent) => {
      if (e.key === "feel_personalization_v1") void load();
    };
    window.addEventListener("storage", sync);
    return () => {
      live = false;
      window.removeEventListener("feel:custom-media", load);
      window.removeEventListener("storage", sync);
      if (current) URL.revokeObjectURL(current);
    };
  }, [key]);
  return media;
}
