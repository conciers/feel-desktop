import { build } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
await build({ configFile: false, root: path.resolve("scripts/lyrics-check"),
  base: "./", plugins: [react()], resolve: { alias: { "@": path.resolve("src") } },
  build: { outDir: process.argv[2], emptyOutDir: false },
});
