import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } from "electron";
import fs from "node:fs";
import path from "node:path";
let tray: Tray | null = null;
let closeToTray = false;
let quitting = false;
export function setupDesktopBehavior(win: BrowserWindow, quit: () => void) {
  const file = path.join(app.getPath("userData"), "desktop-preferences.json");
  try {
    closeToTray =
      JSON.parse(fs.readFileSync(file, "utf8")).closeToTray === true;
  } catch {}
  const restore = () => {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  };
  const ensureTray = () => {
    if (tray) return;
    const image = nativeImage.createFromPath(
      path.join(process.env.VITE_PUBLIC || "", "icon.png"),
    );
    if (image.isEmpty()) return;
    tray = new Tray(image.resize({ width: 20, height: 20 }));
    tray.setToolTip("Feel");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open Feel", click: restore },
        {
          label: "Play / pause",
          click: () =>
            win.webContents.send("overlay:action", { type: "togglePlay" }),
        },
        { type: "separator" },
        {
          label: "Quit Feel",
          click: () => {
            quitting = true;
            quit();
          },
        },
      ]),
    );
    tray.on("double-click", restore);
    tray.on("click", restore);
  };
  if (closeToTray) ensureTray();
  ipcMain.removeAllListeners("window:desktop-preferences");
  ipcMain.on("window:desktop-preferences", (event, value) => {
    if (event.sender !== win.webContents) return;
    closeToTray = value?.closeToTray === true;
    fs.writeFileSync(file, JSON.stringify({ closeToTray }));
    if (closeToTray) ensureTray();
    else {
      tray?.destroy();
      tray = null;
    }
  });
  win.on("close", (event) => {
    if (closeToTray && !quitting && tray) {
      event.preventDefault();
      win.hide();
    }
  });
  const focus = () => {
    if (!win.isDestroyed()) win.webContents.send("window:focus-state", true);
  };
  const blur = () => {
    setTimeout(() => {
      if (!win.isDestroyed())
        win.webContents.send(
          "window:focus-state",
          BrowserWindow.getAllWindows().some((window) => window.isFocused()),
        );
    }, 0);
  };
  app.on("browser-window-focus", focus);
  app.on("browser-window-blur", blur);
  win.once("closed", () => {
    app.removeListener("browser-window-focus", focus);
    app.removeListener("browser-window-blur", blur);
  });
  app.on("before-quit", () => {
    quitting = true;
    tray?.destroy();
    tray = null;
  });
}
