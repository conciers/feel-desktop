import { ipcMain, type BrowserWindow } from "electron";
import {
  searchPublicNeteaseLyrics,
  searchPublicTimedLyrics,
} from "./lyrics-search";

export function registerLyricsProvider(mainWindow: () => BrowserWindow | null) {
  ipcMain.handle("lyrics:public-timed", (event, hint) => {
    if (event.sender !== mainWindow()?.webContents)
      throw new Error("Invalid sender");
    return searchPublicTimedLyrics(hint);
  });
  ipcMain.handle("lyrics:public-netease", (event, hint) => {
    if (event.sender !== mainWindow()?.webContents)
      throw new Error("Invalid sender");
    return searchPublicNeteaseLyrics(hint);
  });
}
