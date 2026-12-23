<div align="center">

# Feel

### Your music, your way.

Feel is a desktop music player for discovering music, building a personal library, and listening with synced lyrics and flexible playback controls.

[![Latest release](https://img.shields.io/github/v/release/conciers/feel-desktop?style=for-the-badge&label=latest%20release&labelColor=111319&color=8b7cff)](https://github.com/conciers/feel-desktop/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/conciers/feel-desktop/total?style=for-the-badge&label=downloads&labelColor=111319&color=6d8cff)](https://github.com/conciers/feel-desktop/releases)
[![Platforms](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-desktop-1fbf9a?style=for-the-badge&labelColor=111319)](https://github.com/conciers/feel-desktop/releases/latest)
[![License](https://img.shields.io/badge/license-source--available-ff7396?style=for-the-badge&labelColor=111319)](./LICENSE)

[Download Feel](https://github.com/conciers/feel-desktop/releases/latest) · [Features](#features) · [Build from source](#run-locally) · [Documentation](#documentation)

</div>

<br />

<p align="center">
  <img src=".github/assets/home.jpg" alt="Feel home screen showing music recommendations" width="100%" />
</p>

## A music player that feels like yours

Explore recommendations, organize tracks in your library, and follow along with lyrics in the full-screen player. Keep playback close with the mini player and desktop overlay.

## Features

- **Discover music** with personalized recommendations, recent listening, and similar tracks.
- **Build your library** with playlists, liked tracks, downloads, and local audio.
- **Follow lyrics** with synced words and artwork-inspired full-screen visuals.
- **Shape playback** with queue controls, speed and pitch, equalizer, and Auto-mix.
- **Keep listening** with the mini player, desktop overlay, and Discord Rich Presence.
- **Take it with you** with the Android app, and control the music on your computer from it.

## Screenshots

These screenshots are stored in `./.github/assets/` in the repository. They are documentation images and are not bundled with the app.

<table>
  <tr>
    <td width="50%" align="center">
      <img src=".github/assets/fullscreen-lyrics.jpg" alt="Full-screen player with synchronized lyrics" width="100%" />
      <sub><b>Full-screen player and lyrics</b></sub>
    </td>
    <td width="50%" align="center">
      <img src=".github/assets/library.jpg" alt="Library with playlists, albums, and artists" width="100%" />
      <sub><b>Your library</b></sub>
    </td>
  </tr>
</table>

## Run locally

### Requirements

- Node.js 22 or newer
- pnpm 10 or newer
- Windows, macOS, or Linux

### Start Feel

```bash
git clone https://github.com/conciers/feel-desktop.git
cd feel-desktop
pnpm install
pnpm dev
```

### Build an installer

```bash
# Windows installer
pnpm electron:build:win

# Linux AppImage and deb packages
pnpm electron:build:linux

# macOS dmg and zip packages
pnpm electron:build:mac

# Android APK, see docs/MOBILE.md
pnpm android:build
```

### Check the project

```bash
pnpm test
pnpm check
```

## Project layout

```text
src/
├── app/          App shell, routes, providers, and global styles
├── widgets/      Sidebar, player bar, full-screen player, and larger UI blocks
├── features/     Playback, lyrics, library, search, settings, and overlay
├── entities/     Track, playlist, artist, and user models
├── shared/       API client, storage, UI primitives, and utilities
└── languages/    Translations
electron/         Main process, preload, IPC, and desktop integrations
native/           Native desktop helpers
api/              Feel API service and deployment configuration
docs/             Design, privacy, storage, setup, and troubleshooting
scripts/          Build and release utilities
signer/           Rust source for request signing
```

## Documentation

- [FAQ and troubleshooting](./docs/FAQ.md)
- [Design guide](./docs/DESIGN.md)
- [Feel on a phone](./docs/MOBILE.md)
- [Privacy](./docs/PRIVACY.md)
- [Local data and storage](./docs/STORAGE.md)
- [Translations](./docs/I18N.md)
- [API setup](./api/README.md)
- [Contributing](./CONTRIBUTING.md)
- [Security reporting](./SECURITY.md)

## Contributing

Read the [contribution guide](./CONTRIBUTING.md) and [license](./LICENSE) before submitting changes. Report problems through [GitHub Issues](https://github.com/conciers/feel-desktop/issues).

## License

Feel is source-available under the **Feel Source-Available & Non-Commercial Contribution License**. Personal, private, non-commercial use and upstream contributions are permitted under the terms in [LICENSE](./LICENSE). It is not an unrestricted open-source license.

