import { app, BrowserWindow, ipcMain, safeStorage, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import spotifyConfig from "../renderer/shared/config/spotify.json";
import {
  authorizeSpotify,
  requestSpotifyToken,
  SPOTIFY_REDIRECT_URI,
  validSpotifyClientId,
  type SpotifySession,
} from "./spotify-oauth";
import {
  createSpotifyLibrary,
  type SpotifyImportOptions,
} from "./spotify-library";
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
const library = createSpotifyLibrary({
  accessToken,
  expire: () => {
    if (!stored) return false;
    stored.expiresAt = 0;
    return true;
  },
});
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
      const profile = await library.get("me");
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
    (event, options?: SpotifyImportOptions) => {
      authorize(event);
      return library.importLibrary(options);
    },
  );
}
