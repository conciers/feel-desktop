import { app, BrowserWindow, screen, type WebContents } from "electron";
import fs from "node:fs";
import path from "node:path";
export class DetachedOverlays {
  private windows = new Map<string, BrowserWindow>();
  private visible = false;
  private lyricsEnabled = true;
  private state: unknown = null;
  constructor(
    private preload: string,
    private index: () => string,
  ) {}
  owns(sender: WebContents) {
    return [...this.windows.values()].some(
      (win) => !win.isDestroyed() && win.webContents === sender,
    );
  }
  ready(sender: WebContents) {
    const win = [...this.windows.values()].find(
      (window) => !window.isDestroyed() && window.webContents === sender,
    );
    if (!win) return;
    if (this.state) win.webContents.send("overlay:state", this.state);
    win.webContents.send("overlay:visibility", win.isVisible());
  }
  private create(part: "lyrics" | "search") {
    const old = this.windows.get(part);
    if (old && !old.isDestroyed()) return old;
    const area = screen.getPrimaryDisplay().workArea;
    let width = Math.min(part === "lyrics" ? 300 : 760, area.width - 40),
      height = Math.min(part === "lyrics" ? 280 : 510, area.height - 40);
    let x =
        part === "lyrics"
          ? area.x + 20
          : Math.round(area.x + (area.width - width) / 2),
      y = part === "lyrics" ? area.y + area.height - height - 20 : area.y + 30;
    if (part === "lyrics") {
      try {
        const bounds = JSON.parse(
          fs.readFileSync(
            path.join(app.getPath("userData"), "lyrics-overlay-position.json"),
            "utf8",
          ),
        );
        width = Math.max(
          240,
          Math.min(Number(bounds.width) || width, area.width - 40),
        );
        height = Math.max(
          220,
          Math.min(Number(bounds.height) || height, area.height - 40),
        );
        if (Number.isFinite(bounds.x) && Number.isFinite(bounds.y)) {
          const display = screen.getDisplayMatching({
            x: bounds.x,
            y: bounds.y,
            width,
            height,
          }).workArea;
          x = Math.min(
            display.x + display.width - width,
            Math.max(display.x, bounds.x),
          );
          y = Math.min(
            display.y + display.height - height,
            Math.max(display.y, bounds.y),
          );
        }
      } catch {}
    }
    const win = new BrowserWindow({
      title: part === "lyrics" ? "Feel Lyrics" : "Feel Search",
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      backgroundMaterial: process.platform === "win32" ? "acrylic" : "none",
      backgroundColor: "#00000000",
      show: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      thickFrame: false,
      minWidth: 240,
      minHeight: 220,
      hasShadow: false,
      webPreferences: {
        preload: this.preload,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        backgroundThrottling: true,
      },
    });
    this.windows.set(part, win);
    win.setAlwaysOnTop(true, "screen-saver", 1);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.webContents.on("did-finish-load", () => {
      if (win.isDestroyed()) return;
      if (this.state) win.webContents.send("overlay:state", this.state);
      if (this.visible && (part !== "lyrics" || this.lyricsEnabled)) {
        if (part === "search") win.show();
        else win.showInactive();
        win.webContents.send("overlay:visibility", true);
      }
    });
    win.on("closed", () => this.windows.delete(part));
    if (part === "lyrics") {
      const saveBounds = () => {
        if (!win.isDestroyed())
          fs.writeFileSync(
            path.join(app.getPath("userData"), "lyrics-overlay-position.json"),
            JSON.stringify(win.getBounds()),
          );
      };
      win.on("moved", saveBounds);
      win.on("resized", saveBounds);
    }
    if (process.env.VITE_DEV_SERVER_URL)
      void win.loadURL(
        `${process.env.VITE_DEV_SERVER_URL}#/overlay?part=${part}`,
      );
    else void win.loadFile(this.index(), { hash: `/overlay?part=${part}` });
    return win;
  }
  resizeLyrics(sender: WebContents, width: number, height: number) {
    const win = this.windows.get("lyrics");
    if (
      !win ||
      win.isDestroyed() ||
      win.webContents !== sender ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    )
      return;
    const bounds = win.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    win.setBounds({
      ...bounds,
      width: Math.round(Math.min(area.width, Math.max(240, width))),
      height: Math.round(Math.min(area.height, Math.max(220, height))),
    });
  }
  setLyrics(enabled: boolean) {
    this.lyricsEnabled = enabled;
    const win = this.windows.get("lyrics");
    if (!enabled) {
      win?.webContents.send("overlay:visibility", false);
      win?.hide();
    } else if (this.visible) {
      this.showLyrics();
    }
  }
  private showLyrics() {
    const win = this.create("lyrics");
    if (!win.webContents.isLoading()) {
      win.showInactive();
      win.webContents.send("overlay:visibility", true);
    }
  }
  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible && this.lyricsEnabled) this.showLyrics();
    if (!visible)
      for (const win of this.windows.values()) {
        if (!win.isDestroyed()) {
          win.webContents.send("overlay:visibility", false);
          win.hide();
        }
      }
  }
  toggleSearch() {
    const existing = this.windows.get("search");
    if (existing && !existing.isDestroyed() && existing.isVisible()) {
      existing.hide();
      existing.webContents.send("overlay:visibility", false);
      return;
    }
    const win = this.create("search");
    if (!win.webContents.isLoading()) {
      win.show();
      win.focus();
      win.webContents.send("overlay:visibility", true);
    }
  }
  closeSearch() {
    const win = this.windows.get("search");
    if (win && !win.isDestroyed()) {
      win.webContents.send("overlay:visibility", false);
      win.hide();
    }
  }
  update(state: unknown) {
    this.state = state;
    for (const win of this.windows.values())
      if (!win.isDestroyed() && win.isVisible())
        win.webContents.send("overlay:state", state);
  }
  destroy() {
    for (const win of [...this.windows.values()])
      if (!win.isDestroyed()) win.destroy();
    this.windows.clear();
  }
}
