const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const output = process.argv[2];
app.setPath("userData", path.join(output, "test-user-data"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 380, height: 300, show: false, webPreferences: {
    preload: path.join(__dirname, "lyrics-check", "preload.cjs"), offscreen: true,
    contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false,
  }});
  const timer = setTimeout(() => { console.error("Rendering check timed out"); app.exit(1); }, 30000);
  ipcMain.on("lyrics-check:done", async (event, result) => {
    if (event.sender !== win.webContents) return;
    clearTimeout(timer);
    fs.writeFileSync(path.join(output, "render-report.json"), JSON.stringify(result, null, 2));
    fs.writeFileSync(path.join(output, "render-check.png"), (await win.webContents.capturePage()).toPNG());
    console.log(JSON.stringify(result));
    app.exit(result.passed ? 0 : 1);
  });
  win.webContents.on("console-message", (_event, details) => { if (details.level === "error") console.error(details.message); });
  await win.loadFile(path.join(output, "index.html"));
});
