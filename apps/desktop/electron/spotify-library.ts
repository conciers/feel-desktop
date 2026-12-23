// reads a signed-in user's spotify library. shared by the desktop main process
// and the phone app, each brings its own token storage.
export interface SpotifyAuth {
  accessToken: () => Promise<string>;
  /** drops the cached access token, false when there is no session to renew */
  expire: () => boolean;
}

export interface SpotifyImportOptions {
  playlists?: boolean;
  liked?: boolean;
}

export function createSpotifyLibrary(auth: SpotifyAuth) {
  async function get(endpoint: string, retry = true): Promise<any> {
    const url = new URL(endpoint, "https://api.spotify.com/v1/");
    if (
      url.origin !== "https://api.spotify.com" ||
      !url.pathname.startsWith("/v1/")
    )
      throw new Error("Invalid Spotify request.");
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${await auth.accessToken()}` },
      signal: AbortSignal.timeout(30000),
    });
    if (response.status === 401 && retry && auth.expire()) {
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
  async function importLibrary(options?: SpotifyImportOptions) {
    const lists =
      options?.playlists === false ? [] : await pages("me/playlists?limit=50");
    const liked =
      options?.liked === false ? [] : tracks(await pages("me/tracks?limit=50"));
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
  }

  return { get, importLibrary };
}
