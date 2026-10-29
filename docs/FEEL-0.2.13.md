# Feel 0.2.13

- Custom song artwork is local to fullscreen lyrics and the active player, including its overlay. Catalog lists, Home, playlists and Discord use original artwork. PNG/JPEG/GIF/MP4 are accepted for custom media; WebP/WebM uploads are disabled. Stream audio remains supported in its provider's format.
- Profile editing is combined into one card with a banner, clickable avatar, display name, bio, Discord username and nickname styles. Twelve bundled font choices, nine effects and accent color are available without premium locks. A manually entered Discord username does not verify account ownership.
- Profile navigation and dropdown transitions are smoother. Switches and range inputs have clearer focus, shadows and active states. Statistics use glass panels and proportional top-artist bars.
- Overlay track info, transport, progress/seek, search and lyrics occupy separate cards. Search expands at the top center into a large non-draggable panel with songs, artists, albums and playlists. It restores the selected overlay position when closed. Shared glass styling uses a lower tint and strong blur like the player.
- Crossfade in Playback reveals a 1–12 second slider and overlaps the outgoing source with the next queued song. Transition playback is cancelled on pause/seek/stop and safely falls back if outgoing audio cannot start. It does not force a next song for an exhausted queue or repeat-one. Buffering can reduce the audible overlap; the outgoing tail uses the original audio without pitch/reverb effects.
- Spotify has a PKCE sign-in and library importer. A Spotify Developer client ID is required. Imported playlists are checkpointed, Liked Songs are matched and saved, and inaccessible/unmatched items are reported. See SPOTIFY-SETUP.md.

Instrumental has moved below Keep across tracks. Its existing stereo vocal reduction remains an approximation: it cannot reliably remove all voices or preserve all centered instruments. True music-only separation requires a trained source-separation model/runtime and is not included in this build.

Validation: production TypeScript/Vite build; 47 existing player/overlay tests; an additional import/crossfade run of 20 tests; 13 API tests. No live Spotify account authorization was possible without credentials. The profile API update is deployed publicly at https://feel-music-api.grassyiris20.chatgpt.site.
