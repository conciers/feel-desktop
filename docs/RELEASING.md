# Private source and Feel updates

Source is kept in the owner's private GitHub repository. Do not publish source archives, `.env` files, signing keys, account databases, or source maps as release assets. Do not add repository links or GitHub tokens to the app.

The release service is hosted at `https://feel-music-api.grassyiris20.chatgpt.site`. It serves signed renderer bundles and the compiled desktop download at `/downloads/Feel.exe`. Publish uploads require an Ed25519 signature for the exact path, content hash, and byte length. Public visitors cannot publish updates.

The signing key is outside this checkout at `D:/Feel-publishing/updates-private.pem`. Back it up securely. Only the public verification key belongs in source or the app. Losing the private key means a new bootstrap EXE is needed to change trust keys.

## Publish

1. Increment `package.json` and run the production build and relevant tests.
2. Build a portable EXE when native code changes. The app and future packages must include the new updater core from 0.2.29 onward.
3. Run `node scripts/publish-release.mjs prepare` from this checkout. It archives `dist/`, refuses source maps, hashes it, and creates a signed manifest.
4. Run `node scripts/publish-release.mjs publish D:/path/to/Feel.exe`. Omit the EXE argument for renderer-only updates. Uploads are in small parts and an interrupted upload may be rerun; immutable completed parts are reused.
5. Verify the live manifest, SHA-256, signature, and download before distributing the link. The manifest is made discoverable only after its artifacts have uploaded.

Override `FEEL_RELEASE_KEY_FILE` and `FEEL_RELEASE_DIR` for a different publishing workstation. Never commit the key or paste it into the app.

## Automatic updates through GitHub

A finished update is two files: `updates/desktop/bundle.tar.gz` (the built `dist/`) and `updates/desktop/release.json` (its version, the live versions it was made from, its SHA-256 and the notes users see). When they are pushed, `.github/workflows/publish-desktop.yml` checks them, signs them and makes them live. It stops without changing anything when the live version is not in `madeFrom`, so an update never takes away something newer that was published from a computer.

The key is the GitHub secret `FEEL_UPDATE_KEY`, with the whole content of `updates-private.pem`. Only the publishing step receives it. Everyone who can push to this repository can publish to all users, so keep write access small. Without the secret the workflow only checks the update.

## Automatic updates from the owner's PC

`scripts/pc-publisher` does the same without a secret on GitHub. "Set up once.bat" finds the key, publishes what is waiting and starts hidden with Windows from then on. Every five minutes it looks at `updates/desktop` on GitHub and runs its own copy of `scripts/publish-desktop-update.mjs` when that is newer than the live version. It only downloads the update, never code to run, and the key never leaves the PC. It lives in `%LOCALAPPDATA%\FeelPublisher`, with a `log.txt`. "Turn off.bat" removes it. It needs the repository to be readable without signing in. The folder for the PC holds the files of `scripts/pc-publisher`, `scripts/publish-desktop-update.mjs` and `apps/desktop/renderer/shared/config/updates.json`.

## Existing users

Copies through 0.2.28 point at an old update service and cannot be redirected remotely. Send those users the new compiled EXE once. Copies with the 0.2.29 core can then receive signed renderer/UI updates through the Feel service, including automatic checks at startup and periodically while running. Native/core changes still require a new EXE; renderer manifests declare their minimum compatible core.

GitHub privacy prevents public access to the hosted source repository. Electron bundles still contain JavaScript that a determined recipient can recover; repository privacy is not executable obfuscation.

Spotify remains unresolved. The release core retains its existing runtime behavior; unused OAuth preparation is not the active sign-in implementation.
