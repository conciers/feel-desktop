# Feel 0.2.27

Removed the colored gradient placeholder from profile settings and the profile page. Both render banners through ProfileBanner.

GIF and MP4 banner selection preserves the original animation in per-account local custom-media storage (up to 100 MB) and syncs a compressed JPEG preview through the existing profile API. Animated selection includes a live preview and clear device-local disclosure. Static PNG/JPEG banners retain zoom and rotation cropping. Animation replacement rolls local media back if the profile update fails. Removal clears the local asset, and no banner preview means no stale animation is rendered.

Important scope: animation is device-local; other devices/viewers get the synced still preview. The existing API only accepts small still-image profile fields.

Production build and banner rendering test passed. Delivery retains the installed 0.2.20 native bundle; unfinished Spotify OAuth remains unshipped. Main executable D:\Feel\Feel.exe.
