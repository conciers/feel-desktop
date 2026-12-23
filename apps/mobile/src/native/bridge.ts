import type { FeelElectronApi } from "../../../desktop/electron/preload";
import {
  searchPublicNeteaseLyrics,
  searchPublicTimedLyrics,
} from "../../../desktop/electron/lyrics-search";
import { parseDeeplink } from "../../../desktop/electron/deeplink";
import type { MainNetResult } from "../../../desktop/electron/netdiag";
import { deviceInfo, invoke, isNative, notify, onNative } from "./host";
import { installNetProxy } from "./netProxy";
import { installMediaSession } from "./mediaSession";
import { installFileSaver } from "./fileSaver";
import { feelSession, youtubeSession } from "./session";
import { spotify } from "./spotify";
import {
  clockOffset,
  signCoverUrl,
  signMonitorRequest,
  signRawPayload,
  signRequest,
  syncClock,
} from "./signer";

const nothing = () => {};
const unsubscribe = () => nothing;
const no = () => Promise.resolve(false);

const EMPTY_CACHE = {
  cacheSize: 0,
  httpCacheSize: 0,
  codeCacheSize: 0,
  serviceWorkerSize: 0,
  indexedDbSize: 0,
  localStorageSize: 0,
  blobStorageSize: 0,
  cachePath: "",
};

const EMPTY_DIAGNOSTICS: MainNetResult = {
  dns: [],
  tcp: [],
  tls: [],
  controls: [],
  trace: null,
  platform: "phone",
};

/**
 * The renderer was written against the electron preload api. This is the same
 * api backed by the phone: whatever the desktop does in its main process either
 * runs here, or in the kotlin host. Window, touch bar and desktop overlay calls
 * have nothing to act on and stay silent.
 */
function createPhoneApi(): FeelElectronApi {
  return {
    platform: deviceInfo().platform,
    isHyprland: false,

    signRequest,
    signMonitorRequest,
    signCoverUrl,
    signRawPayload,
    syncServerTime: async (value) => syncClock(value),
    getServerTimeOffset: async () => clockOffset(),

    authSession: {
      get: () => feelSession.get(),
      set: async (next) => feelSession.set(next),
      refresh: ({ apiBaseUrl, refreshToken }) =>
        feelSession.refresh(apiBaseUrl, refreshToken),
      onChange: (listener) => feelSession.onChange(listener),
    },
    youtubeAuthSession: {
      get: () => youtubeSession.get(),
      set: async (next) => youtubeSession.set(next),
    },

    mintPoToken: (identifier) =>
      invoke("youtube.mint", { payload: { identifier } }),
    youtubeTvSession: () => invoke("youtube.tv-session", { payload: {} }),
    youtubeSolveN: (playerId, values) =>
      invoke("youtube.solve-n", { payload: { playerId, values } }),

    getPublicTimedLyrics: searchPublicTimedLyrics,
    getPublicNeteaseLyrics: searchPublicNeteaseLyrics,

    connectSpotify: spotify.connect,
    getSpotifyStatus: spotify.status,
    configureSpotify: spotify.configure,
    disconnectSpotify: spotify.disconnect,
    importSpotifyLibrary: spotify.importLibrary,

    localTracksList: () =>
      isNative() ? invoke("local.list") : Promise.resolve([]),
    localTracksPick: () => invoke("local.pick"),
    localTracksImport: () =>
      Promise.resolve({ added: [], duplicates: 0, failed: [] }),
    localTracksRemove: (ids) => invoke("local.remove", { ids }),
    pathForFile: () => "",

    // phones record mp4 and the webview plays it as is. an animated gif is only
    // ever needed for discord's desktop rich presence.
    convertMedia: async (bytes, format) => {
      if (format === "mp4") return bytes;
      throw new Error("Animated Discord artwork is made on your computer.");
    },

    getComputerName: async () => deviceInfo().name,
    getAppVersion: async () => deviceInfo().appVersion || __APP_VERSION__,
    diagnoseNetwork: (hosts) =>
      isNative()
        ? invoke("net.diagnose", { hosts })
        : Promise.resolve(EMPTY_DIAGNOSTICS),
    getCacheStats: () =>
      isNative() ? invoke("cache.stats") : Promise.resolve(EMPTY_CACHE),
    clearCoversCache: async () => true,
    clearAudioCache: async () => true,
    clearHttpCache: async () => {
      if (isNative()) await invoke("cache.clear");
      return true;
    },
    openCacheFolder: no,
    openDownloads: no,
    openExportFolder: no,

    onDeeplink: (listener) => {
      const open = (link: unknown) => {
        const target = typeof link === "string" ? parseDeeplink(link) : null;
        if (target) listener(target);
      };
      open(deviceInfo().launchLink);
      deviceInfo().launchLink = undefined;
      return onNative("deeplink", open);
    },
    onWindowStateChange: (listener) =>
      onNative("visibility", (visible: boolean) =>
        listener({
          isMaximized: true,
          isFullScreen: true,
          isVisible: visible,
        }),
      ),
    onWindowFocusChange: (listener) => onNative("visibility", listener),

    // android updates installed apps itself, there is no in-app installer
    checkForUpdates: async () => ({ available: false }),
    downloadUpdate: async () => ({ success: false }),
    quitAndInstall: no,
    onUpdateAvailable: unsubscribe,
    onUpdateDownloadProgress: unsubscribe,
    onUpdateDownloaded: unsubscribe,
    onUpdateError: unsubscribe,
    bundleCheck: async () => ({ available: false }),
    bundleDownloadAndInstall: async () => ({ success: false }),
    bundleHotSwap: no,
    bundleRollback: no,
    bundleGetStatus: async () => ({
      appVersion: __APP_VERSION__,
      bundleVersion: __APP_VERSION__,
      isOta: false,
      sha256: null,
      effectivePath: "",
    }),
    onBundleAvailable: unsubscribe,
    onBundleDownloadProgress: unsubscribe,
    onBundleReady: unsubscribe,
    onBundleStamp: unsubscribe,

    minimize: async () => nothing(),
    toggleMaximize: async () => nothing(),
    toggleFullScreen: async () => nothing(),
    close: async () => nothing(),
    isMaximized: async () => true,
    isFullScreen: async () => true,
    dragStart: nothing,
    dragMove: nothing,
    dragEnd: nothing,
    setAppIcon: async () => nothing(),

    touchbarUpdateState: nothing,
    onTouchBarAction: unsubscribe,
    sendTouchBarAction: nothing,
    getTouchBarInitialState: async () => null,
    onTouchBarRequestSync: unsubscribe,

    // the floating desktop window is the media notification on a phone
    overlayUpdateState: nothing,
    onOverlayAction: unsubscribe,
    sendOverlayAction: nothing,
    toggleOverlay: no,
    isOverlayOpen: no,
    closeOverlay: nothing,
    onOverlayState: unsubscribe,
    getOverlayInitialState: async () => null,
    updateOverlaySettings: nothing,
    pauseOverlayShortcuts: nothing,
    onOverlaySettingsChanged: unsubscribe,
    onOverlayVisibility: unsubscribe,

    discordUpdateState: nothing,
    discordUpdateSettings: nothing,
    getDiscordStatus: async () => ({ connected: false }),
  };
}

export function installBridge(): void {
  installNetProxy();
  installMediaSession();
  installFileSaver();
  window.feelElectron = createPhoneApi();
  if (isNative()) {
    // links leave the app and open where the user is already signed in
    window.open = (url) => {
      if (url) notify("open.external", { url: String(url) });
      return null;
    };
    document.addEventListener("click", (event) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href") ?? "";
      if (!/^https?:/.test(href)) return;
      event.preventDefault();
      notify("open.external", { url: href });
    });
  }
}
