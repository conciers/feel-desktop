# Feel 0.2.14

This release updates the canonical standalone application at `D:\Feel\Feel.exe`.

- Connectivity now groups YouTube and Spotify behind a provider selector. Spotify opens its own sign-in page in a dedicated persistent Electron session, following the interaction pattern inspected in Spotube v3.9.0. No Developer client ID is required. Session cookies and access tokens remain on this device and are not sent to Feel's API. Sign-in must be completed by the user; this update does not claim a live account sign-in was tested.
- Spotify library import continues to match accessible playlists and Liked Songs to Feel's catalog, reporting unmatched songs and inaccessible playlists. This is an import, not automatic continuous synchronization.
- Liner's original lyrics endpoint is used when a separate Liner account is connected. Its public endpoint currently requires authentication (verified HTTP 401); Feel credentials do not unlock it. The separate Liner session is encrypted with Electron safeStorage. Direct provider fallback remains available when no Liner session is connected.
- Home's large track cards now use original artwork. Custom song media requires an explicit player scope and appears only in fullscreen player/lyrics and the active player, including its overlay. Removed My wave and added a greeting with the avatar immediately before the user name.
- Instrumental controls and audio activation are removed. The speed button uses a timer icon at normal speed. Heart buttons animate. The embedded music player now includes its seek/progress bar.
- Player, lyrics, and search overlays use separate native windows. Lyrics has an independently draggable 300×280 rounded card with a saved position. Search opens as a fixed, non-draggable top-center window with a glass surface. Hidden overlay windows do not run animation loops.
- Added independent sidebar positions (left/right/top/bottom), flat filled range sliders, compact switches, and background tiles for None/Real/Add. Removed promotional settings headings.
- Profile identity and editing are followed by decoration/color controls and nickname fonts/effects. Photos and banners can be removed; banners can be zoomed and rotated before saving. Discord username is inline beside @username with a dot and Discord icon.
- Discord avatar decorations use the asset returned by the linked identity. The API enforces that the asset comes from that user's linked Discord profile. Discord OAuth still requires developer configuration; paid shop assets are not bundled.
- Statistics now have a single totals strip, circular top-artist tiles and compact ranked tracks. Counts remain honest to locally recorded playback; old entries gain track artwork as tracks are played again.
- Session locations now use host-provided metadata or a clearly labeled time zone. The current session can be backfilled when Devices is opened. Older sessions that lack metadata are labeled as not recorded, rather than assigned a made-up city.
- Crossfade also applies to manual Next. The outgoing tail and incoming song overlap; it is not claimed to reproduce Apple's proprietary transition implementation exactly.
- Added minimize-to-tray on close with Open/Play-Pause/Quit controls. Only when focused pauses playback outside Feel and resumes the same song only when Feel was responsible for pausing it.

Checks: production TypeScript/Vite build; focused artwork, focus-mode, crossfade and overlay tests; 15 API tests. Spotify and Liner account sign-in and Discord decoration retrieval require user-owned accounts and were not exercised with real credentials.
