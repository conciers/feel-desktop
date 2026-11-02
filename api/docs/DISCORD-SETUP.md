# Discord account linking

The account-link flow is implemented but intentionally disabled until you supply your own Discord Developer application. Discord Rich Presence still works separately through the local Discord app.

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Add this exact OAuth redirect URI:
   `https://feel-music-api.grassyiris20.chatgpt.site/v1/oauth/discord/callback`
3. Configure `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in the Feel API's Sites runtime environment. Mark the secret as secret; never put it in the desktop executable or source.
4. Set `DISCORD_REDIRECT_URI` to the redirect URI above, then redeploy the API to apply the environment settings.
5. Open Settings → Discord and click **Link Discord account**. The user authorizes only the `identify` scope in their browser.

The flow uses a ten-minute, single-use state tied to the signed-in Feel user and a PKCE challenge. Only the Discord ID, public profile information, and link date are stored. Access tokens are revoked after reading the identity and are never stored or returned to the desktop. Unlinking removes the stored association.

Reference: [Discord OAuth2 documentation](https://discord.com/developers/docs/topics/oauth2).
