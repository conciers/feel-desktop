# Feel 0.2.22 search delivery

Corrects the active Search UI in apps/desktop/renderer/features/navigation/ui/AppFrame.tsx. The earlier 0.2.21 edit touched an unused SearchModal. Active search bar and results now use feel-search-panel: 94% theme surface with 60px backdrop diffusion, plus an opaque surface when glass effects are disabled. History content shares the outer panel rather than stacking another transparent glass layer.

Packaging uses the installed 0.2.20 native bundle; unfinished Spotify OAuth remains unshipped. Renderer built from current sources. Main executable remains D:\Feel\Feel.exe.

Visual QA found faint readable ghosting despite the panel blur. Final renderer also applies a 32px filter to the underlying main page while Search is open, disables pointer events there, and hides it from accessibility. Closing Search restores the page. This prevents backdrop compositing from exposing sharp covers or text.
