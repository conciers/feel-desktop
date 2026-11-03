# Feel friend preview (0.2.47)

Share the Windows installer at https://feel-music-api.grassyiris20.chatgpt.site/downloads/FeelSetup.exe . The installer keeps the same application identity and user-data location. Use the portable D:/Feel/Feel.exe for the development PC.

## Hosting and account storage

The public API is https://feel-api.vercel.app . Vercel forwards bounded requests to the Supabase feel-api Edge Function. Supabase Postgres stores the existing accounts, password hashes, hashed expiring sessions, playlists, saved tracks, profiles, artwork and playback history. This retains Feel's existing authenticated API; it does not replace the login protocol with Supabase Auth.

The private feel_private schema is not exposed to anonymous or authenticated PostgREST clients. Tables have RLS enabled with no public policies; API operations authenticate and authorize the Feel session on the server. No database password, service-role key, password pepper or private publishing key belongs in the desktop app.

Existing accounts and sessions were copied with their IDs intact. The old Sites API forwards account requests to Vercel, while it retains signed release storage. The temporary signed migration export/import routes were closed after migration. The migration snapshot contains sensitive server configuration and is kept outside this repository under D:/Feel-publishing for recovery; it must never be published.

The Supabase function sources and Postgres compatibility adapter are in api/supabase/. Vercel gateway sources are in api/vercel/. The API continues using the original password hashing and expiring, rotating sessions. Backups and service availability depend on the configured hosting plans; no service is guaranteed to last forever.

## Features and practical limits

Discovery seeds stay close to the listener's strongest favorites. Recommendations shared by multiple seed radios rank above isolated autoplay tails; artist repetition is capped. Provider recommendations cannot guarantee subjective similarity.

Releases come from favorite/related artist catalogs. Niche presents deeper catalog tracks, excluding the artist's first five tracks and played songs; it is not a claim of verified worldwide play counts. Charts use the available popularity/saved feeds without inventing followers or chart movements.

Lyrics race LRCLIB, AMLL, NetEase, lyrics.ovh and the YouTube Music recording's lyric tab when available. Genuine word timing is preferred, then line timing, then plain lyrics. Incompatible recording durations are displayed as plain text. Line-only word motion is an estimate; plain lyrics are explicitly labeled. Unpublished lyrics and unavailable provider services can still yield no result.

Custom Discord artwork is opt-in. With desktop 0.2.78, a local GIF/video is converted to a compact looping GIF and uploaded to Feel for Rich Presence; static images use a compressed preview. Disabling the option restores the original album artwork. See MEDIA-AND-RPC.md for limits and native-core requirements.

## Publishing

Build and typecheck, then run node scripts/publish-release.mjs prepare once per new version. Publish with:

    node scripts/publish-release.mjs publish <portable-exe> <installer-exe>

Only built renderer archives and executables are public. The source repository remains private. Renderer OTA updates cannot replace native Electron code; native changes require the latest installer.

## First-run tutorial

On a new installation, Feel displays a local computer-name greeting with animated dots for four seconds, then an account invitation and a fade into login. The computer name comes from a restricted main-window IPC call and is neither persisted nor sent to the API.

The seven-step tour begins after the first account is created or signed in on that installation. It highlights Home, Search, Library, Create playlist, Settings and Profile, then finishes on Home. The card follows sidebar position and viewport changes. Progress and per-account completion are stored under feel_onboarding_v1. Back, Next, Skip, keyboard focus trapping and Escape are supported. Existing installations with prior account/settings state skip the intro.

Checks: three onboarding tests cover greeting timing, the authentication handoff, seven-step progression, Back, saved completion, keyboard focus and Skip. The seven existing login tests passed with an increased timeout on the busy test host. TypeScript and the production build passed. Browser visual preview was denied by the local browser permission gate and remains unverified.

Tutorial polish in 0.2.36 removes the icon strip, keeps description height steady, fades step text, animates card positioning, retains the spotlight while route targets mount, and replaces tutorial navigation history entries. Existing tour progress is preserved.

## Expanded lyric sources

Version 0.2.47 adds Better Lyrics, BiniLyrics and Unison fallbacks, stricter response validation, upload-label cleanup, and readable unsynced verse layouts in fullscreen and the overlay. The Windows installer includes the native CORS allowlist update required for the new public catalogues. Older desktop cores need this installer once; a renderer-only update cannot change Electron network policy. Live checks found timed lyrics in all eight catalogue samples; availability and matching remain provider-dependent.
