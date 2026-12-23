// the parts of spotify sign-in that need no node api, shared with the phone app
export const SPOTIFY_REDIRECT_URI = "http://127.0.0.1:43821/spotify/callback";
export type SpotifySession = {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  username?: string;
  avatarUrl?: string;
};
export const validSpotifyClientId = (id: string) => /^[a-f0-9]{32}$/i.test(id);

export function readSpotifyCallback(url: URL, state: string) {
  if (url.pathname !== "/spotify/callback")
    throw new Error("Invalid Spotify callback path.");
  if (url.searchParams.get("state") !== state)
    throw new Error(
      "Spotify callback state did not match. Try signing in again.",
    );
  if (url.searchParams.has("error"))
    throw new Error(
      "Spotify authorization was declined. Try signing in again when ready.",
    );
  const code = url.searchParams.get("code");
  if (!code) throw new Error("Spotify did not return an authorization code.");
  return code;
}
export async function requestSpotifyToken(
  params: URLSearchParams,
  request = fetch,
) {
  const response = await request("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 400
        ? "Spotify authorization expired or was revoked. Sign in again."
        : `Spotify authorization failed (${response.status}). Try again later.`,
    );
  const data = await response.json();
  if (
    typeof data.access_token !== "string" ||
    !data.access_token ||
    !Number.isFinite(data.expires_in)
  )
    throw new Error("Spotify returned an invalid authorization response.");
  return data as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
}
