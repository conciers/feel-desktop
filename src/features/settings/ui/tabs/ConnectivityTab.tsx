import { YoutubeTab } from "./YoutubeTab";

// Spotify account linking is temporarily unavailable.
export function ConnectivityTab({ searchQuery }: { searchQuery?: string }) {
  return <YoutubeTab searchQuery={searchQuery} />;
}

