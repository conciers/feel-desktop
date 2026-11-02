# Feel for Android — native preview

This project uses native Kotlin/Jetpack Compose screens and Media3 playback. It does not embed a WebView or package the desktop web UI. Overlay and Discord RPC are intentionally excluded.

## Glass source

`liquid-glass/src` is copied unchanged from AndroidLiquidGlass tag 1.0.6, commit `896a94a3ade1cc1a940b92365f942a34971fecda`. The upstream catalog's `LiquidBottomTabs`, `LiquidBottomTab`, `LiquidButton`, `LiquidSlider`, `LiquidToggle`, and gesture utilities are included under their original packages. The tab accent changes to neutral white/black; see `UPSTREAM-NOTICE.md`. License and notice files are bundled in the APK.

## Included in this preview

- Native mobile navigation, account login/registration, home, search, library, playlists, profile editing, and settings.
- Existing Feel API accounts and saved library access; account tokens encrypted with Android Keystore.
- Native Media3 player, media notification/session, queue, seeking, volume, speed/pitch, and lyrics screen.
- SoundCloud/YouTube metadata search; direct stream resolution where the provider permits it.
- Persistent offline playlist files, progress, cancellation/retry, and clear-HLS segment downloading.
- Artwork-colored animated backgrounds, native liquid-glass surfaces and spring transitions.
- Feel Connect: Settings → Devices, select a computer signed into the same account. Keep the updated desktop app open. Play/pause, change tracks, seek, adjust volume/speed/pitch, repeat/shuffle, and manage its queue from the phone.

## Known limits

This is not yet full desktop feature parity. YouTube playback now initializes and refreshes a visitor session; live requests returned playable audio and successful byte-range reads. YouTube can still restrict anonymous playback by network or track. Provider authentication, additional lyrics-provider parity and word-level timing, crossfade/equalizer parity, imports, customization, statistics, artwork editing, and several account/settings flows still need completion and device verification. Lyrics availability is provider-dependent. The native build was not installed on the phone after the USB connection was lost; do not treat it as fully tested on-device.

The current APK is a debug-signed preview for direct testing, not a production release. Keep the app's signing identity stable for future upgrades.

## Build

Set `JAVA_HOME` to JDK 21 and configure Android SDK 36 in the ignored `local.properties` or `ANDROID_HOME`.

```powershell
./gradlew.bat :app:testDebugUnitTest :app:assembleDebug
```

Offline-audio tests verify header rejection, complete HLS segment storage, and encrypted-HLS rejection/partial-file cleanup. Player-request tests require a visitor session and verify consistent session headers and client context. The separate desktop TypeScript build also passes after removing the WebView prototype integration.
