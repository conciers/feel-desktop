import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

import {
  SPOTIFY_REDIRECT_URI,
  readSpotifyCallback,
  requestSpotifyToken,
  validSpotifyClientId,
  type SpotifySession,
} from "./spotify-token";

export {
  SPOTIFY_REDIRECT_URI,
  readSpotifyCallback,
  requestSpotifyToken,
  validSpotifyClientId,
  type SpotifySession,
};

export function createSpotifyAuthorization(clientId: string) {
  const verifier = randomBytes(48).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: SPOTIFY_REDIRECT_URI,
    scope:
      "user-read-private playlist-read-private playlist-read-collaborative user-library-read",
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  return {
    verifier,
    state,
    url: `https://accounts.spotify.com/authorize?${params}`,
  };
}
// The browser owns credential entry. Only Spotify's authorization code reaches
// this loopback-only listener; state and PKCE bind it to this sign-in attempt.
export async function authorizeSpotify(
  clientId: string,
  openBrowser: (url: string) => Promise<unknown>,
) {
  if (!validSpotifyClientId(clientId))
    throw new Error("Configure Feel's Spotify Client ID first.");
  const auth = createSpotifyAuthorization(clientId);
  const code = await new Promise<string>((resolve, reject) => {
    let used = false;
    const finish = (error?: Error, value?: string) => {
      if (used) return;
      used = true;
      clearTimeout(timeout);
      server.close();
      if (error) reject(error);
      else resolve(value!);
    };
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", SPOTIFY_REDIRECT_URI);
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      if (req.method !== "GET" || url.pathname !== "/spotify/callback") {
        res.writeHead(404).end("Not found");
        return;
      }
      // Unrelated requests cannot consume a legitimate pending authorization.
      if (url.searchParams.get("state") !== auth.state) {
        res
          .writeHead(400)
          .end("Invalid sign-in state. Return to Feel and try again.");
        return;
      }
      try {
        const value = readSpotifyCallback(url, auth.state);
        res.end(
          "Spotify authorization received. You can close this tab and return to Feel.",
        );
        finish(undefined, value);
      } catch (error) {
        res
          .writeHead(400)
          .end("Spotify authorization was not completed. Return to Feel.");
        finish(error as Error);
      }
    });
    const timeout = setTimeout(
      () =>
        finish(
          new Error("Spotify sign-in timed out. Return to Feel and try again."),
        ),
      180000,
    );
    server.on("error", () =>
      finish(
        new Error(
          "Could not open the Spotify callback on port 43821. Close other Feel sign-in attempts and retry.",
        ),
      ),
    );
    server.listen(43821, "127.0.0.1", () => {
      void openBrowser(auth.url).catch(() =>
        finish(new Error("Could not open your browser for Spotify sign-in.")),
      );
    });
  });
  const data = await requestSpotifyToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      redirect_uri: SPOTIFY_REDIRECT_URI,
      code_verifier: auth.verifier,
    }),
  );
  if (!data.refresh_token)
    throw new Error(
      "Spotify did not grant a persistent session. Try signing in again.",
    );
  return {
    clientId,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  } satisfies SpotifySession;
}
