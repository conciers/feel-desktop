// base url of the share-link redirector (local testing: http://localhost:1193)
export const SHARE_BASE_URL = "https://feel-music-api.grassyiris20.chatgpt.site";

export type ShareEntityType = "artist" | "album" | "playlist" | "track";

// builds a public share link, the redirector bounces it to the feel:// deeplink
export function buildShareUrl(type: ShareEntityType, id: string): string {
  return `${SHARE_BASE_URL}/${type}?id=${encodeURIComponent(id)}`;
}
