const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("lyricsCheck", { done: result => ipcRenderer.send("lyrics-check:done", result) });
