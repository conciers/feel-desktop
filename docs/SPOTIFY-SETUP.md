# Spotify OAuth setup for Feel

Feel now uses Spotify Authorization Code with PKCE. The old web-cookie login is disabled because it could produce anonymous tokens even when the Web Player showed a signed-in account. No Spotify password, client secret, or browser cookie is required by this integration.

## Set up your developer application

1. Open https://developer.spotify.com/dashboard in your browser and create a Spotify application with Web API access.
2. Register this exact redirect URI in its settings: `http://127.0.0.1:43821/spotify/callback`.
3. Copy the public **Client ID**, not Client Secret.
4. In Feel, open Settings > Connectivity > Spotify. Paste the Client ID in the setup card and save it.
5. Click Sign in. Complete Spotify's authorization in your default browser. The callback returns to Feel and imports your selected library sources. Closing the browser before authorizing does not complete sign-in; the pending attempt times out after three minutes.

The callback listener binds only to your own computer at 127.0.0.1 and only runs during sign-in. No hosted callback server is required. Port 43821 must be free.

## Testing and release limitations

Spotify currently requires the developer app owner to have Premium. Development mode allows up to five authenticated Spotify users, and each must be added under the app's User Management. A browser login can succeed while API requests fail with 403 if the user is not allowlisted.

An unrestricted public release needs Spotify's extended-quota approval. Preparing OAuth does not grant that approval. Review Spotify's current eligibility requirements before promising Spotify connection to everyone.

The Client ID saved through the UI is local to this PC. Before distributing a build, put your public Client ID in `apps/desktop/renderer/shared/config/spotify.json` and rebuild; all recipients then use the same configured developer app. Never put a Client Secret in that file or the desktop app.

## Persistence and import

OAuth access and refresh tokens stay in the Electron main process and are encrypted using Electron safeStorage in `spotify-oauth.bin` in Feel's user-data directory. Expired tokens refresh automatically when importing; refresh rotation is saved. Sign out removes the local authorized session. To revoke the grant at Spotify, use your Spotify account's Apps page.

Feel requests user-read-private, playlist-read-private, playlist-read-collaborative and user-library-read. Imports are read-only at Spotify; matching songs are added to Feel. Unsupported or unmatched tracks are reported. Imports are manual or run immediately after connecting; continuous sync is not implemented.

429 errors show the retry delay when Spotify provides one. Feel does not repeatedly poll the Web API for sign-in status. A saved grant is shown as connected across restarts; revoked access is detected on the next API request and prompts reconnection.

## Validation

Tests cover PKCE, unique state, rejection of invalid callbacks and declined consent, the real local HTTP callback with mocked Spotify token exchange, and refresh failures. Real account authorization cannot be verified until a developer Client ID is configured and the user completes consent.

Sources: [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri), [Quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes).
