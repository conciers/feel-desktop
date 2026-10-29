# Feel 0.2.16 — lyrics coverage and verified rendering

## Changes

- Reads LRCLIB Lyricsfile YAML word timestamps, retaining explicit word end times and gaps instead of dropping to LRC line timing. Bounded safe parsing rejects aliases, duplicate keys, unsupported versions and invalid timestamps.
- Adds lyrics.ovh as a plain-text fallback. Its source aggregation broadens coverage without requiring another user login.
- Streams each provider as soon as it finishes; slow or failed providers do not delay the first usable lyrics. Timed candidates still outrank plain text.
- Tightens recording-length matching to avoid applying another recording's timestamps.
- Restores legacy absolute Richsync timestamp support while treating normal relative offsets consistently per line.
- Sends playback rate to the overlay karaoke renderer. Plain text now appears in the lyric card when no timed version exists. Track changes no longer expose the previous track's lyrics.

Installed main executable: `D:\Feel\Feel.exe` (0.2.16). Production build and 29 targeted regression tests passed. The live matrix test and isolated real-renderer verification passed.

## Verification evidence

- Live production-provider matrix: D:/Feel-build/lyrics-live-0.2.16.json
- Real Electron/Chromium rendering report: D:/Feel-build/lyrics-check-0.2.16-rate/render-report.json
- Rendering capture: D:/Feel-build/lyrics-check-0.2.16-rate/render-check.png
- Continuous rendering checks exercise progressive letter masks during a five-second held word, line transitions, pause, resume, backward seek and playback-rate handoff. No user desktop input or account credentials are involved.
- Live samples: Adele — Hello; The Weeknd — Blinding Lights; FUZI — Hello Dust Town; requiem for you — never the same. LRCLIB, AMLL and lyrics.ovh produced usable results for the first three; no configured public provider found the last track.
- NetEase returned risk-control code -462 from this network. Megalobiz returned HTTP 410 and was not added as a working source. These failures are not bypassed or advertised as successful coverage.

## Limits

This does not claim every song or commercial provider is available. Exact phoneme/held-note alignment requires real timings or a separately supplied audio-alignment service; line-only timing remains estimated. No audio or account credentials were uploaded to an alignment service.

Provider references: https://lrclib.net/docs ; https://github.com/tranxuanthang/lyricsfile ; https://github.com/NTag/lyrics.ovh ; https://github.com/amll-dev/amll-ttml-db
