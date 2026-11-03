import { useUiLabel } from "@/languages/UiText";
import { useEffect, useRef, useState, type ReactNode } from "react";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("feel-custom-artwork", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("artwork");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function media(
  key: string,
  file?: File | null,
): Promise<Blob | undefined> {
  if (
    file &&
    !["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(file.type)
  )
    throw new Error("Choose PNG, JPEG, GIF or MP4.");
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "artwork",
        file !== undefined ? "readwrite" : "readonly",
      );
      const req =
        file === null
          ? tx.objectStore("artwork").delete(key)
          : file
            ? tx.objectStore("artwork").put(file, key)
            : tx.objectStore("artwork").get(key);
      tx.oncomplete = () => resolve(file ?? req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export function PlaylistArtwork({
  playlistKey,
  children,
  enabled = true,
  editable = true,
}: {
  playlistKey: string;
  children: ReactNode;
  enabled?: boolean;
  editable?: boolean;
}) {
  const uiLabel = useUiLabel();

  if (playlistKey === "likes" || playlistKey === "downloads") {
    enabled = false;
    editable = false;
  }
  const input = useRef<HTMLInputElement>(null);
  const [blob, setBlob] = useState<Blob>();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => {
      void media(playlistKey)
        .then((value) => {
          if (live)
            setBlob(
              value &&
                ["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(
                  value.type,
                )
                ? value
                : undefined,
            );
        })
        .catch(() => {
          if (live) setError("Cannot read saved artwork.");
        });
    };
    load();
    window.addEventListener("feel:artwork", load);
    return () => {
      live = false;
      window.removeEventListener("feel:artwork", load);
    };
  }, [playlistKey]);
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  if (!enabled) return <>{children}</>;
  return (
    <div className="absolute inset-0 group/artwork">
      {url ? (
        blob?.type.startsWith("video/") ? (
          <video
            src={url}
            autoPlay
            muted
            loop
            playsInline
            onError={() =>
              setError("This video format cannot be played. Try MP4.")
            }
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <img
            src={url}
            alt={uiLabel("Custom playlist artwork")}
            onError={() =>
              setError("This image cannot be displayed. Try PNG, JPEG, or GIF.")
            }
            className="absolute inset-0 w-full h-full object-cover"
          />
        )
      ) : (
        children
      )}
      {editable && (
        <>
          <button
            type="button"
            aria-label={uiLabel("Change playlist artwork")}
            title={uiLabel(
              "Choose an image, GIF, or video. Saved on this device.",
            )}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              input.current?.click();
            }}
            className="absolute inset-0 z-10 border-0 bg-black/0 hover:bg-black/35 focus-visible:bg-black/35 transition-colors cursor-pointer flex items-center justify-center text-white"
          >
            <span className="opacity-0 group-hover/artwork:opacity-100 group-focus-within/artwork:opacity-100 text-sm font-medium rounded-lg bg-black/50 px-3 py-2">
              {busy ? uiLabel("Saving…") : uiLabel("Change artwork")}
            </span>
          </button>
          {blob && (
            <button
              type="button"
              aria-label={uiLabel("Restore original playlist artwork")}
              title={uiLabel("Restore original artwork")}
              className="absolute right-2 top-2 z-20 rounded-lg bg-black/70 text-white border-0 px-2 py-1 opacity-0 group-hover/artwork:opacity-100 focus:opacity-100 cursor-pointer"
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  await media(playlistKey, null);
                  setBlob(undefined);
                  window.dispatchEvent(new Event("feel:artwork"));
                } catch {
                  setError("Could not restore artwork.");
                }
              }}
            >
              ↺
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif,video/mp4"
            hidden
            onClick={(e) => e.stopPropagation()}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (
                !["image/png", "image/jpeg", "image/gif", "video/mp4"].includes(
                  file.type,
                )
              ) {
                setError("Choose a PNG, JPEG, GIF or MP4 file.");
                return;
              }
              if (file.size > 100 * 1024 * 1024) {
                setError("Choose a file smaller than 100 MB.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await media(playlistKey, file);
                setBlob(file);
                window.dispatchEvent(new Event("feel:artwork"));
              } catch {
                setError(
                  "Artwork could not be saved. Check available disk space.",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </>
      )}
      {error && (
        <div
          role="alert"
          className="absolute bottom-0 inset-x-0 z-20 bg-black/90 p-2 text-xs text-white"
          onClick={(e) => e.stopPropagation()}
        >
          {error}
          <button
            type="button"
            aria-label={uiLabel("Dismiss artwork error")}
            onClick={() => setError("")}
          >
            {" "}
            ×
          </button>
        </div>
      )}
    </div>
  );
}
