import { useEffect, useState } from "react";
import { FaSpotify, FaYoutube } from "react-icons/fa";
import { YoutubeTab } from "./YoutubeTab";
import { SpotifyTab } from "./SpotifyTab";
export function ConnectivityTab({ searchQuery }: { searchQuery?: string }) {
  const [provider, setProvider] = useState("youtube");
  useEffect(() => {
    const query = searchQuery?.toLowerCase() || "";
    if (query.includes("spotify")) setProvider("spotify");
    else if (query.includes("youtube")) setProvider("youtube");
  }, [searchQuery]);
  return (
    <div className="flex flex-col gap-6">
      <div className="min-h-0">
        {provider === "youtube" ? (
          <YoutubeTab searchQuery={searchQuery} />
        ) : (
          <SpotifyTab searchQuery={searchQuery} />
        )}
      </div>
      <div
        className="sticky bottom-0 flex rounded-full bg-bg-panel p-1 gap-1 self-center border border-border-primary"
        role="tablist"
        aria-label="Connectivity provider"
      >
        {[
          ["youtube", "YouTube", FaYoutube],
          ["spotify", "Spotify", FaSpotify],
        ].map(([id, label, Icon]) => (
          <button
            type="button"
            key={id as string}
            role="tab"
            aria-selected={provider === id}
            onClick={() => setProvider(id as string)}
            className={`flex items-center gap-2 rounded-full px-6 py-2 text-xs transition-all ${provider === id ? "bg-text-primary text-bg-primary shadow" : "bg-transparent text-text-secondary"}`}
          >
            {typeof Icon !== "string" && <Icon size={15} />} {label as string}
          </button>
        ))}
      </div>
    </div>
  );
}
