import { UiText } from "@/languages/UiText";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/features/auth";
import { downloadedTracks } from "@/shared/storage/offlineDb";
import cover from "./downloadsCover.svg";
export function DownloadsCard({ viewMode }: { viewMode: string }) {
  const owner = useAuthStore((s) => s.user?.id),
    navigate = useNavigate();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (owner)
        void downloadedTracks(owner)
          .then((t) => {
            if (live) setCount(t.length);
          })
          .catch(() => {});
      else setCount(0);
    };
    load();
    window.addEventListener("downloads:changed", load);
    return () => {
      live = false;
      window.removeEventListener("downloads:changed", load);
    };
  }, [owner]);
  return (
    <button
      type="button"
      onClick={() => navigate("/library/playlist?id=downloads")}
      className={
        viewMode === "list"
          ? "flex items-center gap-4 p-2 rounded-md bg-transparent border-0 text-left text-text-primary cursor-pointer hover:bg-white/5"
          : "flex flex-col gap-2 bg-transparent border-0 p-0 text-left text-text-primary cursor-pointer group"
      }
    >
      <img
        src={cover}
        alt=""
        className={
          viewMode === "list"
            ? "h-12 w-12 rounded-md"
            : "aspect-square w-full rounded-md transition-transform group-hover:scale-[1.015]"
        }
      />
      <span>
        <strong className="block text-base font-medium">
          <UiText id="a862c2b21b5e" />
        </strong>
        <span className="text-sm text-text-secondary">
          {count}
          <UiText id="2a5f5c803698" />
        </span>
      </span>
    </button>
  );
}
