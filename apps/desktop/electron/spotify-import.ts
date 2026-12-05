import { app, BrowserWindow, ipcMain, safeStorage, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import spotifyConfig from "../src/shared/config/spotify.json";
import {
  authorizeSpotify,
  requestSpotifyToken,
  SPOTIFY_REDIRECT_URI,
  validSpotifyClientId,
  type SpotifySession,
} from "./spotify-oauth";
let stored: SpotifySession | null = null;
let loaded = false;
let signingIn: Promise<unknown> | null = null;
let refreshing: Promise<string> | null = null;
const sessionFile = () =>
  path.join(app.getPath("userData"), "spotify-oauth.bin");
const configFile = () =>
  path.join(app.getPath("userData"), "spotify-client.json");
function loadSession() {
  if (!loaded) {
    loaded = true;
    try {
      const data = JSON.parse(
        safeStorage.decryptString(fs.readFileSync(sessionFile())),
      );
      if (
        data.clientId &&
        data.accessToken &&
        data.refreshToken &&
        Number.isFinite(data.expiresAt)
      )
        stored = data;
    } catch {
      stored = null;
    }
  }
  return stored;
}
function saveSession(value: SpotifySession | null) {
  if (value) {
    if (!safeStorage.isEncryptionAvailable())
      throw new Error(
        "Secure Spotify session storage is unavailable on this computer.",
      );
    const temporary = sessionFile() + ".tmp";
    fs.writeFileSync(
      temporary,
      safeStorage.encryptString(JSON.stringify(value)),
    );
    fs.renameSync(temporary, sessionFile());
  } else if (fs.existsSync(sessionFile())) fs.unlinkSync(sessionFile());
  stored = value;
  loaded = true;
}
function clientId() {
  try {
    return (
      JSON.parse(fs.readFileSync(configFile(), "utf8")).clientId ||
      spotifyConfig.clientId
    );
  } catch {
    return spotifyConfig.clientId;
  }
}
async function accessToken(): Promise<string> {
  const value = loadSession();
  if (!value)
    throw new Error("Sign in to Spotify to authorize library access.");
  if (Date.now() < value.expiresAt - 60000) return value.accessToken;
  if (!refreshing)
    refreshing = (async () => {
      const data = await requestSpotifyToken(
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: value.refreshToken,
          client_id: value.clientId,
        }),
      );
      saveSession({
        ...value,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || value.refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
      });
      return data.access_token;
    })().finally(() => {
      refreshing = null;
    });
  return refreshing;
}
async function get(endpoint: string, retry = true): Promise<any> {
  const url = new URL(endpoint, "https://api.spotify.com/v1/");
  if (
    url.origin !== "https://api.spotify.com" ||
    !url.pathname.startsWith("/v1/")
  )
    throw new Error("Invalid Spotify request.");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${await accessToken()}` },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401 && retry && stored) {
    stored.expiresAt = 0;
    return get(endpoint, false);
  }
  if (!response.ok) {
    if (response.status === 429)
      throw new Error(
        `Spotify is rate-limiting requests. ${response.headers.get("Retry-After") ? `Wait ${response.headers.get("Retry-After")} seconds before importing again.` : "Wait before trying again."}`,
      );
    if (response.status === 403)
      throw new Error(
      "Spotify denied API access (403). In development mode, add this Spotify account in your app's User Management and check the developer owner's Premium subscription.",
      );
    throw new Error(
      `Spotify returned ${response.status}. ${response.status === 401 ? "Sign out and reconnect Spotify." : "Try again later."}`,
    );
  }
  return response.json();
}
async function pages(path: string) {
  const all: any[] = [];
  const seen = new Set<string>();
  let next: string | null = path;
  while (next) {
    if (seen.has(next)) throw new Error("Invalid Spotify pagination.");
    seen.add(next);
    const data = await get(next);
    all.push(...(data.items || []));
    next = data.next;
  }
  return all;
}
const tracks = (rows: any[]) =>
  rows
    .map((x) => x.item || x.track)
    .filter((x) => x && x.type === "track" && !x.is_local)
    .map((x) => ({
      sourceId: x.id,
      title: x.name,
      artists: (x.artists || []).map((a: any) => a.name),
      durationMs: x.duration_ms,
    }));
export function registerSpotifyImport(getMain: () => BrowserWindow | null) {
  const authorize = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== getMain()?.webContents)
      throw new Error("Unauthorized window.");
  };
  const configuration = () => ({
    clientId: clientId(),
    configured: validSpotifyClientId(clientId()),
    redirectUri: SPOTIFY_REDIRECT_URI,
  });
  ipcMain.handle("spotify:configure", (event, value: string) => {
    authorize(event);
    if (signingIn || refreshing)
      throw new Error("Wait for the current Spotify operation to finish.");
    const id = typeof value === "string" ? value.trim() : "";
    if (!validSpotifyClientId(id))
      throw new Error(
        "Enter Spotify's 32-character public Client ID, not a client secret.",
      );
    if (clientId() !== id) saveSession(null);
    fs.writeFileSync(configFile(), JSON.stringify({ clientId: id }));
    return configuration();
  });
  ipcMain.handle("spotify:connect", async (event) => {
    authorize(event);
    if (signingIn) return signingIn;
    signingIn = (async () => {
      const value = await authorizeSpotify(clientId(), (url) =>
        shell.openExternal(url),
      );
      saveSession(value);
      const profile = await get("me");
      saveSession({
        ...value,
        username: profile.display_name || profile.id,
        avatarUrl: profile.images?.[0]?.url || "",
      });
      return {
        connected: true,
        username: stored!.username,
        avatarUrl: stored!.avatarUrl,
        ...configuration(),
      };
    })().finally(() => {
      signingIn = null;
    });
    return signingIn;
  });
  ipcMain.handle("spotify:status", async (event) => {
    authorize(event);
    const value = loadSession();
    return {
      connected: !!value,
      username: value?.username,
      avatarUrl: value?.avatarUrl,
      ...configuration(),
    };
  });
  ipcMain.handle("spotify:disconnect", (event) => {
    authorize(event);
    if (signingIn || refreshing)
      throw new Error(
        "Wait for Spotify sign-in to finish before disconnecting.",
      );
    saveSession(null);
    return { connected: false };
  });
  ipcMain.handle(
    "spotify:import-library",
    async (event, options?: { playlists?: boolean; liked?: boolean }) => {
      authorize(event);
      const lists =
        options?.playlists === false
          ? []
          : await pages("me/playlists?limit=50");
      const liked =
        options?.liked === false
          ? []
          : tracks(await pages("me/tracks?limit=50"));
      const playlists: any[] = [],
        skipped: string[] = [];
      for (const list of lists) {
        try {
          playlists.push({
            id: list.id,
            title: list.name,
            tracks: tracks(
              await pages(
                `playlists/${encodeURIComponent(list.id)}/items?limit=50`,
              ),
            ),
          });
        } catch (error) {
          // A rate limit or expired authorization must stop the import, not be
          // misreported as a playlist with no accessible songs.
          if (!(error instanceof Error) || !/403|404/.test(error.message))
            throw error;
          skipped.push(list.name);
        }
      }
      return { playlists, liked, skipped };
    },
  );
}
