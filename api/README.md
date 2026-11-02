# Feel API

A public HTTPS backend for the Feel desktop app. Production runs on Cloudflare Workers through Sites with durable D1 storage. It does not depend on the developer's computer staying on.

Production: https://feel-music-api.grassyiris20.chatgpt.site

Health: https://feel-music-api.grassyiris20.chatgpt.site/health

Endpoint documentation: https://feel-music-api.grassyiris20.chatgpt.site/docs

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

`.openai/hosting.json` records the existing Site identity and the `DB` database binding. `drizzle/` holds schema-only migrations. Deployments apply these migrations before updating the Worker. Never run schema changes during requests.

The migrated password pepper is stored server-side in the private `config` table. Local deployments may use the `PASSWORD_PEPPER` environment secret. Preserve and securely back up the pepper: rotating it without a password migration invalidates existing passwords. Never embed it in the desktop application or commit it.

The API is intended to be public at the network layer, while account data requires Bearer authorization. The public `/health` and `/docs` endpoints describe availability and the contract. Do not put a platform sign-in gate in front of the desktop API.

## Current limits before a general release

This is a functioning first backend, not a complete music-service platform. Email verification, password recovery, account abuse controls beyond rate limits, automated backups/restore drills, operational alerting, and load testing still need setup. Libraries and playlists persist in D1, but storage quotas and hosting availability depend on the hosting account.

Music search and playback use the desktop client's existing providers. This backend does not supply a licensed music catalog, host audio, or implement server streaming fallback. Lyrics and server catalog endpoints explicitly return `503` until providers are configured. Explore and leaderboard endpoints currently expose empty states; personalized recommendations are limited to saved favorites. Signed desktop updates and installers are distributed through the existing release storage.

`x-user-id` and other client identity/signature headers are never accepted as authentication. Bearer sessions authorize requests; the inherited desktop signer is not an API security boundary.

The stable desktop endpoint `https://feel-api.vercel.app` forwards to this Worker. Accounts, sessions, libraries, and history are stored in D1. Offline playlist audio and metadata stay on each listener’s PC in the separate persistent `feel_offline_v1` database and are excluded from normal cache cleanup.
