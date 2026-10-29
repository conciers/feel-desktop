# Main Feel executable

Use **D:\Feel\Feel.exe** as the canonical standalone app. It is portable and does not need an installer. The user requested a single stable executable for future work.

For future changes, edit the source in this repository and run `pnpm build:main`. Close Feel before replacing its executable. The build script compiles the source, packages the production bundles, replaces `D:\Feel\Feel.exe`, and removes its temporary unpacked build directories. Keep this stable filename and location unless the user asks otherwise.

The source, API and user's normal Feel data remain separate. Replacing the executable does not reset the profile, library or preferences. The build command updates the local file; it does not configure automatic internet updates.

Cleanup status: automatic approval review rejected both removing the old build directories and deleting an explicit list of obsolete EXE files. The older copies therefore still remain under D:\Feel-build and the repository's release directory. Do not describe those files as deleted. The canonical EXE at D:\Feel\Feel.exe was successfully created and verified before cleanup was attempted.

Electron binaries inside node_modules are development tools and must remain available for future builds.
