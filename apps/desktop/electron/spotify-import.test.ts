// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import {
  authorizeSpotify,
  createSpotifyAuthorization,
  readSpotifyCallback,
  requestSpotifyToken,
  SPOTIFY_REDIRECT_URI,
} from "./spotify-oauth";
afterEach(() => vi.unstubAllGlobals());
it("uses S256 PKCE with a unique state and no client secret", () => {
  const a = createSpotifyAuthorization("a".repeat(32));
  const url = new URL(a.url);
  expect(url.searchParams.get("code_challenge")).toBe(
    createHash("sha256").update(a.verifier).digest("base64url"),
  );
  expect(url.searchParams.get("redirect_uri")).toBe(SPOTIFY_REDIRECT_URI);
  expect(url.searchParams.has("client_secret")).toBe(false);
  expect(createSpotifyAuthorization("a".repeat(32)).state).not.toBe(a.state);
});
it("rejects wrong state, declined consent, and missing codes", () => {
  expect(() =>
    readSpotifyCallback(
      new URL(SPOTIFY_REDIRECT_URI + "?state=wrong&code=x"),
      "right",
    ),
  ).toThrow(/state/);
  expect(() =>
    readSpotifyCallback(
      new URL(SPOTIFY_REDIRECT_URI + "?state=right&error=access_denied"),
      "right",
    ),
  ).toThrow(/declined/);
  expect(() =>
    readSpotifyCallback(
      new URL(SPOTIFY_REDIRECT_URI + "?state=right"),
      "right",
    ),
  ).toThrow(/code/);
});
it("completes the real loopback callback, ignores wrong state, and exchanges the matching code", async () => {
  const realFetch = globalThis.fetch;
  const tokenRequest = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          access_token: "test-access",
          refresh_token: "test-refresh",
          expires_in: 3600,
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal("fetch", tokenRequest);
  const result = await authorizeSpotify("a".repeat(32), async (url) => {
    const state = new URL(url).searchParams.get("state")!;
    const wrong = await realFetch(
      SPOTIFY_REDIRECT_URI + "?state=wrong&code=bad",
    );
    expect(wrong.status).toBe(400);
    const correct = await realFetch(
      SPOTIFY_REDIRECT_URI + "?state=" + state + "&code=sample-code",
    );
    expect(correct.status).toBe(200);
  });
  expect(result.refreshToken).toBe("test-refresh");
  const params = new URLSearchParams(
    (tokenRequest.mock.calls as any)[0][1].body,
  );
  expect(params.get("code")).toBe("sample-code");
  expect(params.get("code_verifier")).toBeTruthy();
  expect(params.has("client_secret")).toBe(false);
});
it("fails visibly when Spotify rejects a refresh token", async () => {
  const request = vi.fn(async () => new Response("{}", { status: 400 }));
  await expect(
    requestSpotifyToken(
      new URLSearchParams({ grant_type: "refresh_token" }),
      request,
    ),
  ).rejects.toThrow(/revoked/);
});
