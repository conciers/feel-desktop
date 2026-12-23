# Feel on a phone

The phone app is the desktop app's renderer inside a small Android app, with its own
layout for a touch screen. It signs in to the same account and uses the same Feel API,
YouTube, lyrics and import code.

## How it is put together

| Folder                          | Holds                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/mobile/src/overrides/`    | Phone versions of renderer files. A file here replaces the one at the same path under `apps/desktop/renderer/`, for every import (`apps/mobile/vite.overrides.ts`) |
| `apps/mobile/src/shell/`, `ui/` | Bottom tab bar, sheets                                                                                                                                             |
| `apps/mobile/src/connect/`      | Remote control of the computer                                                                                                                                     |
| `apps/mobile/src/native/`       | The phone's `window.feelElectron`: same api as the electron preload, backed by Kotlin                                                                              |
| `apps/mobile/worker/`           | The hidden YouTube page's script, built from `apps/desktop/electron/youtube/`                                                                                      |
| `apps/mobile/android/`          | The Android app: a webview, the network proxy, playback service, encrypted storage                                                                                 |

A change in `apps/desktop/renderer/` reaches the phone on its own. If the file has a phone
version in `overrides/`, look at both.

## Controlling the computer

Feel on a computer reports its player to `/v1/connect/sync` and picks up commands there.
The phone reads `/v1/connect/devices` and sends commands to
`/v1/connect/devices/{id}/commands`. While a computer on the same account plays and the
phone does not, every play button on the phone acts on that computer
(`overrides/features/player/engine/playerEngine.ts`). The device picker in the player
switches between them and moves the music over.

## What works differently from the desktop

| Desktop                      | Phone                                                              |
| ---------------------------- | ------------------------------------------------------------------ |
| Sidebar                      | Bottom tab bar                                                     |
| Overlay window               | Floating player (picture-in-picture) when leaving the app          |
| Media keys, taskbar buttons  | Lock screen, notification, headset buttons                         |
| Drag and drop of audio files | The phone's file picker                                            |
| Discord Rich Presence        | Sent by Feel on the computer. Phones have no local Discord app api |
| Window, tray and app icon    | Not there                                                          |
| In-app updates               | Installing a newer APK                                             |

## Working on the screens

```bash
pnpm mobile:dev
```

Open <http://localhost:5180> in a browser with a phone-sized viewport. Requests to
YouTube and other hosts without open CORS only work inside the Android app.

## Building the APK

Needs JDK 17 or newer and the Android SDK (platform 36) with `ANDROID_HOME` set.

```bash
pnpm android:build
```

The APK is in `apps/mobile/android/app/build/outputs/apk/release/`. Without a key it is
signed with the debug key of the machine that built it: fine for your own phone, but an
update has to come from the same machine. For releases set `FEEL_ANDROID_KEYSTORE`,
`FEEL_ANDROID_KEYSTORE_PASSWORD`, `FEEL_ANDROID_KEY_ALIAS` and
`FEEL_ANDROID_KEY_PASSWORD`. Never commit the key.

Android 10 or newer is required. There is no iPhone app: `apps/mobile/src` would run in
one, but the native side has only been written for Android.
