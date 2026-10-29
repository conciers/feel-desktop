# Feel 0.2.26

Song artwork now uses an image/video preview with a separate Remove button revealed on hover, keyboard focus, and touch devices. The standalone enable switch and Remove action were removed. Uploads still apply only to lyrics and the active player. The Use custom background row was removed; saved custom backgrounds can be reapplied directly from their card.

Removed Discord avatar decoration controls and their settings-only API request. Discord username is now directly below Username in the profile form and saves with Save profile.

Nickname effects use gentler glow, gradient, shimmer, aurora, silver, sunset, and emboss styles. Font previews render without an effect; effect previews use the default font. Existing server identifiers are retained through a compatibility mapping, covered by two round-trip/legacy tests. Reduced-motion disables shimmer animation.

Renderer production build and TypeScript check passed. Delivery retains the installed 0.2.20 native bundle; unfinished Spotify OAuth remains unshipped. Main executable D:\Feel\Feel.exe.
