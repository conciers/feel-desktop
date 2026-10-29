# Feel 0.2.15

- Removed the Liner account card and provider authentication handlers. Lyrics use independent public searches across LRCLIB, AMLL, and NetEase. Failed or missing providers do not prevent other results. Public catalog coverage varies; this does not promise access to every commercial provider.
- Prefer source word timing. Richsync offsets remain relative to their line; held words retain their full source duration. Line-only lyrics receive estimated successive word durations for a smooth reveal, not audio-derived exact phoneme alignment. Plain lyrics remain plain.
- Fullscreen and the independently resizable lyric overlay share the Braccato karaoke renderer and theme. Overlay uses the same Kawarp animated cover background, including the selected custom artwork preview; small song/artist header replaces drag instructions. The overlay uses subtitle stage layout so the active line stays visible instead of scrolling outside the small card. A dedicated corner grip resizes the transparent window and remembers its bounds; it validates the sending window and clamps size to the display.
- Rounded overlay controls use proper play/pause icons. The main player has a thin cover-colored seek line; color sampling follows custom artwork when enabled.
- Search/sidebar surfaces use stronger diffusion to retain cover colors without recognizable artwork. Horizontal sidebar is centered below the header with settings/profile controls and working click regions.
- Removed custom name color controls. Existing name effects remain. Banner/photo removal is available on hover/focus; photo replacement and banner cropping remain available.

## Verification

Production TypeScript/Vite build passed. Targeted parser, public provider fallback, detached windows, overlay clock/visibility and synchronization tests passed. Native checks confirmed the card displays, its resize grip changes its size independently, and the horizontal sidebar Settings button works. The final subtitle-layout adjustment is installed at D:\Feel\Feel.exe. Native inspection confirmed the current lyric remains visible, the resized dimensions restore correctly, and the paused main/overlay clocks agree (29.454 seconds in the player and 29 seconds in the overlay's whole-second display). Playback was left paused. Exact sung-word timing still depends on source data; line-only timing is estimated. Live provider availability and exact song timing depend on public source data.

## Provider references

- https://lrclib.net/docs
- https://github.com/amll-dev/amll-ttml-db
- https://doc.amlldb.bikonoo.com/
- https://github.com/moehmeni/syncedlyrics/blob/main/syncedlyrics/providers/netease.py (endpoint reference; no third-party cookies copied)
