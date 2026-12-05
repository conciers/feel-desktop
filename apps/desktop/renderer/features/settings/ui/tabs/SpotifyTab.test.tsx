import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: { id: "test-account" }, importer: vi.fn(), connect: vi.fn(), status: vi.fn() }));
vi.mock("@/features/auth/store/authStore", () => ({ useAuthStore: Object.assign((selector: any) => selector({ user: mocks.user }), { getState: () => ({ user: mocks.user }) }) }));
vi.mock("@/shared/api", () => ({ api: { likeTrack: vi.fn() }, getAuthSession: () => null }));
vi.mock("@/features/library/services/import/manager/clientImportManager", () => ({ matchPlaylist: vi.fn().mockResolvedValue({ approvedTracks: [] }) }));
vi.mock("@/features/library/services/import/manager/finalizeImport", () => ({ finalizeImportedPlaylist: vi.fn() }));
import { SpotifyTab } from "./SpotifyTab";
describe("Spotify library controls", () => {
  let container: HTMLDivElement, root: Root;
  beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks();
    mocks.status.mockResolvedValue({ connected: true, username: "Listener" });
    mocks.importer.mockResolvedValue({ playlists: [], liked: [], skipped: [] });
    window.feelElectron = { getSpotifyStatus: mocks.status, connectSpotify: mocks.connect, importSpotifyLibrary: mocks.importer } as never;
    container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); delete window.feelElectron; });
  const button = (label: string) => Array.from(container.querySelectorAll("button")).find(x => x.textContent === label)!;
  it("passes the selected import sources and saves the options for this account", async () => {
    await act(async () => root.render(<SpotifyTab />));
    act(() => (container.querySelector('[aria-label="Import Spotify playlists"]') as HTMLButtonElement).click());
    await act(async () => button("Import now").click());
    expect(mocks.importer).toHaveBeenCalledWith({ playlists: false, liked: true });
    expect(JSON.parse(localStorage.getItem("feel_spotify_options_test-account")!)).toEqual({ playlists: false, liked: true });
  });
  it("does not import or claim a connection when sign-in is cancelled", async () => {
    mocks.status.mockResolvedValue({ connected: false });
    mocks.connect.mockResolvedValue({ connected: false });
    await act(async () => root.render(<SpotifyTab />));
    await act(async () => button("Sign in").click());
    expect(mocks.importer).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Spotify connection cancelled.");
  });
  it("explains missing OAuth setup and disables sign-in until configured", async () => {
    mocks.status.mockResolvedValue({ connected: false, configured: false });
    await act(async () => root.render(<SpotifyTab />));
    expect(container.textContent).toContain("Spotify setup required");
    expect(container.textContent).toContain("http://127.0.0.1:43821/spotify/callback");
    expect(button("Sign in").disabled).toBe(true);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
});
