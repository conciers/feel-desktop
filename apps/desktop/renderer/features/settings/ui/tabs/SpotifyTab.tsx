import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useRef, useState } from "react";
import {
  SpotifyFill,
  Playlist2Line,
  HeartLine,
  Refresh2Line,
} from "@mingcute/react";
import {
  AccountCard,
  accountCardActionClassName,
  ToggleSwitch,
} from "@/shared/ui";
import { SettingRow, SettingSection } from "../controls";
type ImportOptions = { playlists: boolean; liked: boolean };
function readOptions(account?: string): ImportOptions {
  try {
    const saved = JSON.parse(
      localStorage.getItem(`feel_spotify_options_${account}`) || "{}",
    );
    return {
      playlists: saved.playlists !== false,
      liked: saved.liked !== false,
    };
  } catch {
    return { playlists: true, liked: true };
  }
}
import { useAuthStore } from "@/features/auth/store/authStore";
import { api } from "@/shared/api";
import { matchPlaylist } from "@/features/library/services/import/manager/clientImportManager";
import { finalizeImportedPlaylist } from "@/features/library/services/import/manager/finalizeImport";
import type { ClientImportedTrack } from "@/features/library/services/import/importTypes";
export function SpotifyTab({ searchQuery }: { searchQuery?: string }) {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user);
  const [connection, setConnection] = useState<{
    connected: boolean;
    username?: string;
    avatarUrl?: string;
  }>({ connected: false });
  const [options, setOptions] = useState(() => readOptions(user?.id));
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [clientId, setClientId] = useState("");
  const connectionRevision = useRef(0);
  useEffect(() => {
    let live = true;
    const revision = ++connectionRevision.current;
    setOptions(readOptions(user?.id));
    const status = window.feelElectron?.getSpotifyStatus;
    if (!status) {
      setStatusLoading(false);
      return;
    }
    setStatusLoading(true);
    status()
      .then((value) => {
        if (live && revision === connectionRevision.current) {
          setConnection(value);
          setConfigured(value.configured !== false);
          setClientId(value.clientId || "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (live) setStatusLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user?.id]);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  function changeOptions(value: Partial<ImportOptions>) {
    const next = { ...options, ...value };
    setOptions(next);
    try {
      localStorage.setItem(
        `feel_spotify_options_${user?.id}`,
        JSON.stringify(next),
      );
    } catch {}
  }
  async function signIn() {
    if (!window.feelElectron?.connectSpotify || !user) return;
    ++connectionRevision.current;
    setBusy(true);
    setMessage("");
    try {
      const account = await window.feelElectron.connectSpotify();
      setConnection(account);
      setMessage("Spotify connected.");
      if (account.connected) await importLibrary(account);
      else setMessage("Spotify connection cancelled.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not connect Spotify.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    ++connectionRevision.current;
    setBusy(true);
    setMessage("");
    try {
      await window.feelElectron?.disconnectSpotify?.();
      setConnection({ connected: false });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not sign out of Spotify.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function importLibrary(accountConnection = connection) {
    if (
      !window.feelElectron?.importSpotifyLibrary ||
      !user ||
      !accountConnection.connected
    )
      return;
    if (!options.playlists && !options.liked) {
      setMessage("Choose playlists or liked songs to import.");
      return;
    }
    const account = user.id;
    const ensureAccount = () => {
      if (useAuthStore.getState().user?.id !== account)
        throw new Error("Account changed. Import stopped.");
    };
    setBusy(true);
    setMessage("Reading your Spotify library…");
    try {
      const library = await window.feelElectron.importSpotifyLibrary(options);
      let imported = 0,
        missing = 0,
        playlists = 0;
      async function match(title: string, tracks: ClientImportedTrack[]) {
        ensureAccount();
        return matchPlaylist(
          {
            source: "spotify",
            sourceUrl: "https://open.spotify.com",
            title,
            tracks,
          },
          {
            onProgress: (progress) =>
              setMessage(
                `${title}: matching ${progress.result.imported + progress.result.skipped} of ${progress.result.total} songs…`,
              ),
          },
        );
      }
      const checkpointKey = `feel_spotify_import_${account}`;
      const done: Record<string, string> = JSON.parse(
        localStorage.getItem(checkpointKey) || "{}",
      );
      for (const playlist of library.playlists) {
        if (done[playlist.id]) continue;
        const matched = await match(playlist.title, playlist.tracks);
        ensureAccount();
        const saved = await finalizeImportedPlaylist(
          playlist.title,
          "Imported from Spotify",
          matched.approvedTracks,
        );
        done[playlist.id] = saved.playlistId;
        localStorage.setItem(checkpointKey, JSON.stringify(done));
        imported += saved.saved;
        missing += playlist.tracks.length - saved.saved;
        playlists++;
      }
      if (library.liked.length) {
        const liked = await match("Liked Songs", library.liked);
        for (const track of liked.approvedTracks) {
          ensureAccount();
          await api.likeTrack(track.id);
          imported++;
        }
        missing += library.liked.length - liked.approvedTracks.length;
      }
      window.dispatchEvent(new Event("library:changed"));
      setMessage(
        `Imported ${playlists} playlists and ${imported} songs. ${missing} songs could not be matched.${library.skipped.length ? ` Spotify did not grant access to: ${library.skipped.join(", ")}.` : ""}`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Spotify import failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-[22px]">
      {!configured && (
        <section className="rounded-2xl bg-white/5 p-5 flex flex-col gap-3">
          <h3 className="m-0 text-sm font-semibold">
            <UiText id="6faa2ea561ba" />
          </h3>
          <p className="m-0 text-xs text-text-secondary">
            <UiText id="13166a7b804e" />
          </p>
          <code className="text-xs select-text">
            <UiText id="806af4068d95" />
          </code>
          <label className="text-xs flex flex-col gap-2">
            <UiText id="3dd6223f9403" />
            <input
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="rounded-xl bg-black/25 border border-white/10 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            disabled={busy || !/^[a-f0-9]{32}$/i.test(clientId.trim())}
            className={`${accountCardActionClassName} bg-text-primary/85 text-bg-primary self-start`}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await window.feelElectron?.configureSpotify?.(
                  clientId.trim(),
                );
                if (result) {
                  setConfigured(result.configured);
                  setMessage(
                    "Spotify is configured. Click Sign in to authorize your account in your browser.",
                  );
                }
              } catch (error) {
                setMessage(
                  error instanceof Error
                    ? error.message
                    : "Could not save Spotify setup.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <UiText id="0aba9ab847ce" />
          </button>
          <p className="m-0 text-xs text-text-secondary">
            <UiText id="3051394df5cb" />
          </p>
        </section>
      )}
      {!searchQuery?.trim() && (
        <AccountCard
          media={
            connection.avatarUrl ? (
              <img
                src={connection.avatarUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : undefined
          }
          placeholderIcon={<SpotifyFill size={24} />}
          title={
            connection.connected
              ? connection.username || "Spotify account"
              : "Not signed in"
          }
          subtitle={
            connection.connected
              ? "Spotify account"
              : "Sign in to import your Spotify library"
          }
          loading={statusLoading}
          action={
            <button
              type="button"
              disabled={
                busy ||
                statusLoading ||
                !configured ||
                !user ||
                !window.feelElectron?.connectSpotify
              }
              onClick={() => void (connection.connected ? signOut() : signIn())}
              className={`${accountCardActionClassName} ${connection.connected ? "bg-text-primary/70 text-bg-primary/85 hover:bg-text-primary/85" : "bg-text-primary/85 text-bg-primary hover:bg-text-primary"}`}
            >
              {connection.connected
                ? uiLabel("Sign out")
                : busy
                  ? uiLabel("Connecting…")
                  : uiLabel("Sign in")}
            </button>
          }
        />
      )}
      <SettingSection label="Library">
        <SettingRow
          title={uiLabel("Import playlists")}
          description="Bring saved and created Spotify playlists into Feel."
          explained
          icon={<Playlist2Line size={20} />}
          searchQuery={searchQuery}
          control={
            <ToggleSwitch
              checked={options.playlists}
              disabled={busy}
              onChange={(playlists) => changeOptions({ playlists })}
              ariaLabel="Import Spotify playlists"
            />
          }
        />
        <SettingRow
          title={uiLabel("Import liked songs")}
          description="Add matching songs from Spotify Liked Songs to your Feel favorites."
          explained
          icon={<HeartLine size={20} />}
          searchQuery={searchQuery}
          control={
            <ToggleSwitch
              checked={options.liked}
              disabled={busy}
              onChange={(liked) => changeOptions({ liked })}
              ariaLabel="Import Spotify liked songs"
            />
          }
        />
        <SettingRow
          title={uiLabel("Import library")}
          description="Match your Spotify library to songs available in Feel. Previously imported playlists are skipped."
          explained
          icon={<Refresh2Line size={20} />}
          searchQuery={searchQuery}
          control={
            <button
              type="button"
              disabled={
                busy ||
                !connection.connected ||
                (!options.playlists && !options.liked)
              }
              onClick={() => void importLibrary()}
              className="h-9 rounded-[10px] px-4 text-xs font-medium bg-text-primary/85 text-bg-primary hover:bg-text-primary transition-colors disabled:opacity-40 disabled:cursor-default cursor-pointer"
            >
              {busy && connection.connected
                ? uiLabel("Importing…")
                : uiLabel("Import now")}
            </button>
          }
        />
      </SettingSection>
      <p
        role="status"
        aria-live="polite"
        className="m-0 text-xs text-text-secondary leading-relaxed"
      >
        {message ||
          uiLabel(
            "Your Spotify session stays on this device. Songs that cannot be matched are reported after import.",
          )}
      </p>
    </div>
  );
}
