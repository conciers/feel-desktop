# Feel 0.2.23

Settings and Search share SETTINGS_GLASS_SURFACE and DIALOG_BACKDROP_SURFACE. Search results render through a body portal, like Settings, outside the animated app shell. The portal follows the main region's bounds with ResizeObserver, preserving sidebar and player layout. The prior custom search tint and direct page blur were removed.

Production renderer built successfully. DialogSurfaceLayer test verifies portal placement, anchor sizing, and observer cleanup. This delivery reuses the installed 0.2.20 native bundle; incomplete Spotify OAuth changes remain unshipped.
