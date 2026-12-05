import { ipcMain, type BrowserWindow } from "electron";
// Public metadata search only; no accounts, cookies, or stored provider credentials.
export function registerLyricsProvider(mainWindow: () => BrowserWindow | null) {
  ipcMain.handle("lyrics:public-timed", async (event, hint) => {
    if (event.sender !== mainWindow()?.webContents)
      throw new Error("Invalid sender");
    if (typeof hint?.title !== "string" || typeof hint?.artist !== "string")
      return null;
    const normalize = (s: string) =>
      s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const title = hint.title.slice(0, 240),
      artist = hint.artist.slice(0, 240);
    try {
      const response = await fetch(
        "https://amlldb.bikonoo.com/api/search-lyrics",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: title, type: "title" }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) return null;
      const data = await response.json();
      const rows = Array.isArray(data) ? data : data.results || data.data || [];
      const match = rows.find(
        (r: any) =>
          [r.title, ...(r.titles || [])].some(
            (t: string) => normalize(t || "") === normalize(title),
          ) &&
          [r.artist, ...(r.artists || [])].some(
            (a: string) =>
              normalize(artist).includes(normalize(a || "")) &&
              normalize(a || "").length > 0,
          ),
      );
      const file = match?.file;
      if (typeof file !== "string" || !/^[a-zA-Z0-9_-]+\.ttml$/.test(file))
        return null;
      const lyrics = await fetch(
        `https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main/raw-lyrics/${file}`,
        { signal: AbortSignal.timeout(8000) },
      );
      if (!lyrics.ok) return null;
      const content = await lyrics.text();
      if (content.length > 1000000) return null;
      return { content, title: match.title, artist: match.artist };
    } catch {
      return null;
    }
  });
  ipcMain.handle("lyrics:public-netease", async (event, hint) => {
    if (event.sender !== mainWindow()?.webContents)
      throw new Error("Invalid sender");
    if (typeof hint?.title !== "string" || typeof hint?.artist !== "string")
      return null;
    const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    try {
      const params = new URLSearchParams({
        s: `${hint.title} ${hint.artist}`.slice(0, 400),
        limit: "10",
        type: "1",
        offset: "0",
      });
      const response = await fetch(
        `https://music.163.com/api/search/pc?${params}`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (!response.ok) return null;
      const data = await response.json();
      const match = data.result?.songs?.find(
        (r: any) =>
          norm(r.name || "") === norm(hint.title) &&
          r.artists?.some(
            (a: any) =>
              norm(hint.artist).includes(norm(a.name || "")) &&
              norm(a.name || "").length > 0,
          ) &&
          (!hint.durationMs ||
            !r.duration ||
            Math.abs(r.duration - hint.durationMs) <
              Math.max(15000, hint.durationMs * 0.15)),
      );
      if (!Number.isSafeInteger(match?.id)) return null;
      const lyrics = await fetch(
        `https://music.163.com/api/song/lyric?id=${match.id}&lv=1`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (!lyrics.ok) return null;
      const content = (await lyrics.json()).lrc?.lyric;
      if (
        typeof content !== "string" ||
        content.length > 1000000 ||
        !/\[\d+:\d+/.test(content)
      )
        return null;
      return {
        content,
        title: match.name,
        artist: match.artists.map((a: any) => a.name).join(", "),
      };
    } catch {
      return null;
    }
  });
}
