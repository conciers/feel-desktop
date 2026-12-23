// @ts-nocheck
// Compatibility snapshot from the installed 0.2.20 core; Spotify remains unresolved.
import { BrowserWindow as F, ipcMain as V, session as K } from "electron";
import { spotifySecretBytes as Re, generateTotp as Be } from "../renderer/features/library/services/import/sources/spotify/spotifyTotp";
// electron/spotify-import.ts
var Ve = null, He = "", Ue = 0, We = () => K.fromPartition("persist:feel-spotify");
async function Ge(e) {
	if (He && Date.now() < Ue - 6e4) return He;
	let t = await (await e.fetch("https://open.spotify.com/", {
		credentials: "include",
		signal: AbortSignal.timeout(2e4)
	})).text(), n = t.match(/<script[^>]*id=["']session["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
	if (n) try {
		let e = JSON.parse(n);
		if (e.accessToken && !e.isAnonymous) return He = e.accessToken, Ue = e.accessTokenExpirationTimestampMs || Date.now() + 3e5, He;
	} catch {}
	let r = t.match(/src="(https:\/\/open\.spotifycdn\.com\/cdn\/build\/(?:mobile-)?web-player\/(?:mobile-)?web-player\.[a-f0-9]+\.js)"/)?.[1];
	if (!r) throw Error("Spotify changed its web sign-in format. Reconnect or try again later.");
	let i = [...(await (await e.fetch(r, { signal: AbortSignal.timeout(2e4) })).text()).matchAll(/\{secret:(["'])((?:\\.|(?!\1)[^\\])*)\1,version:(\d+)\}/g)].sort((e, t) => Number(t[3]) - Number(e[3]));
	if (!i.length) throw Error("Spotify web authentication is temporarily unavailable.");
	let a = Re(i[0][2].replace(/\\(.)/g, "$1")), o = await (await e.fetch("https://open.spotify.com/api/server-time", { signal: AbortSignal.timeout(1e4) })).json(), s = new URLSearchParams({
		reason: "init",
		productType: "web-player",
		totp: await Be(a, Date.now()),
		totpServer: await Be(a, Number(o.serverTime) * 1e3),
		totpVer: i[0][3]
	}), c = await e.fetch("https://open.spotify.com/api/token?" + s, {
		credentials: "include",
		signal: AbortSignal.timeout(2e4)
	});
	if (!c.ok) throw Error(`Spotify session could not be verified (${c.status}). Reconnect Spotify.`);
	let l = await c.json();
	if (!l.accessToken || l.isAnonymous) throw Error("Sign in to Spotify first.");
	return He = l.accessToken, Ue = l.accessTokenExpirationTimestampMs || Date.now() + 3e5, He;
}
async function Ke(e) {
	let t = new URL(e, "https://api.spotify.com/v1/");
	if (t.origin !== "https://api.spotify.com" || !t.pathname.startsWith("/v1/")) throw Error("Invalid Spotify request.");
	let n = await fetch(t, {
		headers: { Authorization: `Bearer ${await Ge(We())}` },
		signal: AbortSignal.timeout(3e4)
	});
	if (!n.ok) throw n.status === 401 && (He = "", Ue = 0), Error(`Spotify returned ${n.status}. Reconnect your account or try again later.`);
	return await n.json();
}
async function qe(e) {
	let t = [], n = /* @__PURE__ */ new Set(), r = e;
	for (; r;) {
		if (n.has(r)) throw Error("Invalid Spotify pagination.");
		n.add(r);
		let e = await Ke(r);
		t.push(...e.items || []), r = e.next;
	}
	return t;
}
var Je = (e) => e.map((e) => e.item || e.track).filter((e) => e && e.type === "track" && !e.is_local).map((e) => ({
	sourceId: e.id,
	title: e.name,
	artists: (e.artists || []).map((e) => e.name),
	durationMs: e.duration_ms
}));
function Ye(e) {
	let t = (t) => {
		if (t.sender !== e()?.webContents) throw Error("Unauthorized window.");
	};
	V.handle("spotify:connect", async (n) => {
		if (t(n), Ve && !Ve.isDestroyed()) return Ve.focus(), { connected: !1 };
		let r = We();
		return r.setPermissionRequestHandler((e, t, n) => n(!1)), await new Promise((t, n) => {
			let i = new F({
				title: "Connect Spotify · Feel",
				width: 1060,
				height: 740,
				parent: e() || void 0,
				backgroundColor: "#111111",
				webPreferences: {
					session: r,
					nodeIntegration: !1,
					contextIsolation: !0,
					sandbox: !0
				}
			});
			Ve = i, i.setMenuBarVisibility(!1);
			let a = !1, o = !1, s = !1, c = "", l = () => {
				clearTimeout(u), clearInterval(m), r.cookies.removeListener("changed", p), r.webRequest.onBeforeSendHeaders(null);
			}, u = setTimeout(() => {
				a || (a = !0, n(Error(c || "Spotify sign-in timed out. Try again.")), i.close());
			}, 3e5), d = async () => {
				if (a || o || i.isDestroyed()) return;
				let e = i.webContents.getURL();
				if (/^https:\/\/(accounts|open)\.spotify\.com\//.test(e) && (await r.cookies.get({ name: "sp_dc" })).length) {
					if (!s && new URL(e).hostname === "accounts.spotify.com") s = !0, await i.loadURL("https://open.spotify.com/");
					else {
						o = !0;
						try {
							let e = await Ke("me");
							a || (a = !0, l(), t({
								connected: !0,
								username: e.display_name || e.id,
								avatarUrl: e.images?.[0]?.url || ""
							}), i.close());
						} catch (e) {
							c = e instanceof Error ? e.message : "Spotify session verification failed.", o = !1;
						}
					}
				}
			}, f = () => void d().catch((e) => {
				c = e instanceof Error ? e.message : "Could not open Spotify Web Player.";
			}), p = (e, t) => {
				t.name === "sp_dc" && f();
			}, m = setInterval(f, 2e3);
			r.cookies.on("changed", p), r.webRequest.onBeforeSendHeaders({ urls: ["https://api.spotify.com/*", "https://api-partner.spotify.com/*"] }, (e, t) => {
				let n = Object.entries(e.requestHeaders).find(([e]) => e.toLowerCase() === "authorization")?.[1];
				typeof n == "string" && n.startsWith("Bearer ") && (He = n.slice(7), Ue = Date.now() + 3e5, f()), t({ requestHeaders: e.requestHeaders });
			}), i.webContents.on("did-navigate", f), i.webContents.on("did-navigate-in-page", f), i.webContents.on("did-finish-load", f), i.webContents.setWindowOpenHandler(() => ({ action: "deny" })), i.on("closed", () => {
				Ve = null, l(), a || (a = !0, t({ connected: !1 }));
			}), i.loadURL("https://accounts.spotify.com/").catch((e) => {
				s || e?.code === "ERR_ABORTED" || a || (a = !0, clearTimeout(u), n(/* @__PURE__ */ Error("Could not load Spotify sign-in.")), i.close());
			});
		});
	}), V.handle("spotify:status", async (e) => {
		t(e);
		try {
			if (!(await We().cookies.get({ name: "sp_dc" })).length) return { connected: !1 };
			let e = await Ke("me");
			return {
				connected: !0,
				username: e.display_name || e.id,
				avatarUrl: e.images?.[0]?.url || ""
			};
		} catch {
			return { connected: !1 };
		}
	}), V.handle("spotify:disconnect", async (e) => (t(e), He = "", Ue = 0, await We().clearStorageData(), { connected: !1 })), V.handle("spotify:import-library", async (e, n) => {
		t(e);
		let r = n?.playlists === !1 ? [] : await qe("me/playlists?limit=50"), i = n?.liked === !1 ? [] : Je(await qe("me/tracks?limit=50")), a = [], o = [];
		for (let e of r) try {
			a.push({
				id: e.id,
				title: e.name,
				tracks: Je(await qe(`playlists/${encodeURIComponent(e.id)}/items?limit=50`))
			});
		} catch {
			o.push(e.name);
		}
		return {
			playlists: a,
			liked: i,
			skipped: o
		};
	});
}

export { Ye as registerSpotifyImport };
