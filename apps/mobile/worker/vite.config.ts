import path from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;

// one classic script, kotlin loads it into a hidden youtube.com page where it
// mints the tokens the player needs. same code as the desktop worker window.
export default defineConfig({
  root: here,
  resolve: { alias: { electron: path.resolve(here, "ipc.ts") } },
  build: {
    outDir: path.resolve(here, "../dist-worker"),
    emptyOutDir: true,
    target: "chrome111",
    lib: {
      entry: path.resolve(here, "main.ts"),
      name: "FeelWorkerBundle",
      formats: ["iife"],
      fileName: () => "worker.js",
    },
  },
});
