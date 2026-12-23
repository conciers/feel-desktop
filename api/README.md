# Feel API

A public HTTPS backend for the Feel desktop app. Production runs on Vercel with a Turso (SQLite) database. The same worker code also runs on Cloudflare with D1. It does not depend on the developer's computer staying on.

Production: https://feel-api.vercel.app

Health: https://feel-api.vercel.app/health

Endpoint documentation: https://feel-api.vercel.app/docs

## Implemented

- Account registration and login; salted PBKDF2-SHA256 password hashes with a separately stored server pepper.
- Random opaque access tokens (15 minutes) and rotating refresh tokens (30 days); only token hashes are stored.
- Private per-user track/album/artist/playlist saves, playlist editing and ordering with revision checks.
- Listening history, optional public profiles, follows, and a favorites collection.
- IP/account rate limits, bounded JSON requests, parameterized SQL, explicit authorization, and restrictive cover-proxy host allowlisting.
- Account deletion using password confirmation: `DELETE /v1/me` with `{ "password": "..." }`.
- Uploaded profile pictures are resized by the desktop client and saved as bounded raster data URLs. SVG uploads are rejected.
- Discord identity linking is implemented with single-use state and PKCE. It stays disabled until developer OAuth credentials are configured; see [Discord setup](./docs/DISCORD-SETUP.md).

## Run locally

Requires Node.js 24 or later. No package installation is needed.

```powershell
cd api
node scripts/local-server.mjs
```

The local server listens on `127.0.0.1:1337`. SQLite state and a local password pepper live in ignored `.local/`. Back up both together. Local and hosted accounts are separate.

```powershell
node --test tests/api.test.mjs
node scripts/build.mjs
node scripts/validate-artifact.mjs
```

## Hosting

The Vercel project `feel-api` deploys `api/vercel` (root directory) and imports the worker from `api/worker`.

1. Connect a Turso database to the project, production environment only. This sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. Deploy. The build runs `scripts/migrate.mjs`, which applies the files in `drizzle/` that the database has not seen, and stops the deployment when that fails. Never run schema changes during requests.

The first build creates the password pepper and stores it in the private `config` table, next to the accounts. A database backup includes it. Without it no password works, so never change or delete it. The local server uses `.local/pepper` instead.

Optional variables: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `GENIUS_ACCESS_TOKEN`.

Release storage (`/updates`, `/downloads`) is not set up on Vercel and answers `503`. `.openai/hosting.json` belongs to the earlier Cloudflare site.

The API is intended to be public at the network layer, while account data requires Bearer authorization. The public `/health` and `/docs` endpoints describe availability and the contract. Do not put a platform sign-in gate in front of the desktop API.

## Current limits before a general release

This is a functioning first backend, not a complete music-service platform. Email verification, password recovery, account abuse controls beyond rate limits, automated backups/restore drills, operational alerting, and load testing still need setup. Libraries and playlists persist in the database, but storage quotas and hosting availability depend on the hosting account.

Music search and playback use the desktop client's existing providers. This backend does not supply a licensed music catalog, host audio, or implement server streaming fallback. Lyrics and server catalog endpoints explicitly return `503` until providers are configured. Explore and leaderboard endpoints currently expose empty states; personalized recommendations are limited to saved favorites. Signed desktop updates and installers need release storage, see Hosting.

`x-user-id` and other client identity/signature headers are never accepted as authentication. Bearer sessions authorize requests; the inherited desktop signer is not an API security boundary.

Accounts, sessions, libraries, and history are stored in the Turso database. Offline playlist audio and metadata stay on each listener’s PC in the separate persistent `feel_offline_v1` database and are excluded from normal cache cleanup.
