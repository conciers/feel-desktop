import {
  createSpotifyLibrary,
  type SpotifyImportOptions,
} from "../../../desktop/electron/spotify-library";
import {
  SPOTIFY_REDIRECT_URI,
  readSpotifyCallback,
  requestSpotifyToken,
  validSpotifyClientId,
  type SpotifySession,
} from "../../../desktop/electron/spotify-token";
import spotifyConfig from "@/shared/config/spotify.json";
import { invoke, secureGet, secureSet } from "./host";

const SESSION_KEY = "spotify";
const CLIENT_KEY = "feel_spotify_client_id";
const SCOPE =
  "user-read-private playlist-read-private playlist-read-collaborative user-library-read";

let signingIn: Promise<ReturnType<typeof publicStatus>> | null = null;
let refreshing: Promise<string> | null = null;

function readSession(): SpotifySession | null {
  try {
    const value = JSON.parse(secureGet(SESSION_KEY) ?? "null");
    return value?.accessToken && value.refreshToken ? value : null;
  } catch {
    return null;
  }
}

const saveSession = (value: SpotifySession | null) =>
  secureSet(SESSION_KEY, value ? JSON.stringify(value) : null);

const clientId = () =>
  localStorage.getItem(CLIENT_KEY) || spotifyConfig.clientId;

const configuration = () => ({
  clientId: clientId(),
  configured: validSpotifyClientId(clientId()),
  redirectUri: SPOTIFY_REDIRECT_URI,
});

function publicStatus() {
  const session = readSession();
  return {
    connected: session !== null,
    username: session?.username,
    avatarUrl: session?.avatarUrl,
    ...configuration(),
  };
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const randomToken = (size: number) =>
  base64Url(crypto.getRandomValues(new Uint8Array(size)));

async function accessToken(): Promise<string> {
  const session = readSession();
  if (!session)
    throw new Error("Sign in to Spotify to authorize library access.");
  if (Date.now() < session.expiresAt - 60_000) return session.accessToken;
  refreshing ??= requestSpotifyToken(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: session.refreshToken,
      client_id: session.clientId,
    }),
    window.fetch,
  )
    .then((data) => {
      saveSession({
        ...session,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || session.refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
      });
      return data.access_token;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const library = createSpotifyLibrary({
  accessToken,
  expire: () => {
    const session = readSession();
    if (!session) return false;
    saveSession({ ...session, expiresAt: 0 });
    return true;
  },
});

async function signIn() {
  const id = clientId();
  if (!validSpotifyClientId(id))
    throw new Error("Configure Feel's Spotify Client ID first.");
  const verifier = randomToken(48);
  const state = randomToken(32);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const params = new URLSearchParams({
    client_id: id,
    response_type: "code",
    redirect_uri: SPOTIFY_REDIRECT_URI,
    scope: SCOPE,
    state,
    code_challenge_method: "S256",
    code_challenge: base64Url(new Uint8Array(digest)),
  });
  // the phone's own browser owns the credential entry. the native side listens
  // on the same loopback address as the desktop app and hands back the callback.
  const callback = await invoke<string>("spotify.authorize", {
    url: `https://accounts.spotify.com/authorize?${params}`,
    state,
  });
  const data = await requestSpotifyToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      client_id: id,
      code: readSpotifyCallback(new URL(callback), state),
      redirect_uri: SPOTIFY_REDIRECT_URI,
      code_verifier: verifier,
    }),
    window.fetch,
  );
  if (!data.refresh_token)
    throw new Error(
      "Spotify did not grant a persistent session. Try signing in again.",
    );
  const session: SpotifySession = {
    clientId: id,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  saveSession(session);
  const profile = await library.get("me");
  saveSession({
    ...session,
    username: profile.display_name || profile.id,
    avatarUrl: profile.images?.[0]?.url || "",
  });
  return publicStatus();
}

export const spotify = {
  status: () => Promise.resolve(publicStatus()),
  connect: () => {
    signingIn ??= signIn().finally(() => {
      signingIn = null;
    });
    return signingIn;
  },
  configure: async (value: string) => {
    if (signingIn || refreshing)
      throw new Error("Wait for the current Spotify operation to finish.");
    const id = value.trim();
    if (!validSpotifyClientId(id))
      throw new Error(
        "Enter Spotify's 32-character public Client ID, not a client secret.",
      );
    if (clientId() !== id) saveSession(null);
    localStorage.setItem(CLIENT_KEY, id);
    return configuration();
  },
  disconnect: async () => {
    if (signingIn || refreshing)
      throw new Error(
        "Wait for Spotify sign-in to finish before disconnecting.",
      );
    saveSession(null);
    return { connected: false };
  },
  importLibrary: (options?: SpotifyImportOptions) =>
    library.importLibrary(options),
};
