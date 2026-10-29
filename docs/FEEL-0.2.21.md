# Feel 0.2.21 search delivery

Search now uses the same full-window dim/blur backdrop as Settings (black 15%, blur 2px) and the same panel surface colors and 60px diffusion for the bar, history, and results. Clicking the backdrop closes Search. Existing glass-off preferences disable blur globally.

Delivery: D:\Feel\Feel.exe.
Staging: D:\Feel-build\main-stage-0.2.21-search.

The renderer was rebuilt and typechecked. This delivery deliberately reuses the installed 0.2.20 native bundle from main-stage-0.2.20/dist-electron, so the unfinished Spotify OAuth work in the workspace is not shipped. Spotify remains unresolved.
