# Feel 0.2.12

- Profile shortcut sits below Settings in the sidebar. Avatars are circular, with optional accent rings or glow. Profile settings include banner upload, accent color, gradient names and animated shimmer.
- Devices lists the account's active sessions with approximate sign-in locations. Hover or focus another session to terminate it. Revocation removes both access and refresh tokens. Older sessions without metadata show Location unavailable.
- Appearance has nested navigation for visual effects, backgrounds and song artwork. Removed named theme presets and the six redundant appearance sliders. Lyrics customization remains in the right-click menu.
- Lyrics menu has four sizes, provider/sync information, Blur/Clear styling, smooth/minimal transitions and an offset slider. Inactive line blur transitions smoothly. Fullscreen idle hides the cursor, including over child controls.
- Instrumental in Speed & Pitch performs stereo center cancellation, reducing centered vocals in some mixes. It is vocal reduction, not source separation, and may reduce instruments or silence mono recordings. Turning it off restores the original audio path.
- Overlay defaults to the bottom-right corner. Player and lyrics use the fullscreen animated cover engine, with a separate Search button. Search includes songs and artists; selecting an artist displays their songs. Glass and fullscreen animation settings also govern the overlay.
- Song artwork override accepts images, GIFs and videos on this device. Song rows, Home track cards, main/ fullscreen player and overlay use the override. A JPEG preview is uploaded for Discord RPC; Discord receives a still image, not local video/GIF playback. Remove deletes the uploaded preview and local file. The uploaded preview has a public URL for Discord to fetch.
- My wave has two seed artwork buttons and a rounded play icon. Clicking a seed changes the wave seed without starting playback.
- Library cover mosaics recover the first four distinct track covers even when the API or old cache returns an empty cover array.

## Verification and service limits

The hosted API is https://feel-music-api.grassyiris20.chatgpt.site. Account/profile/session changes use Feel authentication. Public Home feeds still use the original public music service without Feel credentials. Lyrics coverage and word timing depend on the provider/recording; line-only sources cannot supply word synchronization.

Discord OAuth remains prepared but requires the developer credentials in [DISCORD-SETUP.md](./DISCORD-SETUP.md). Approximate locations are captured from the hosting network's geolocation metadata at login; no GPS is requested. Local artwork animations do not sync to other devices.
