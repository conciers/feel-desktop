import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import pkg from "../../package.json" with { type: "json" };
import { contentSecurityPolicyPlugin } from "../../vite.csp.ts";
import { phoneOverrides } from "./vite.overrides.ts";

const here = import.meta.dirname;
const renderer = path.resolve(here, "../desktop/renderer");

// the phone app is the desktop renderer with a phone shell around it: features,
// stores and api clients come from "@", anything that needs a different shape
// on a small touch screen lives in src/overrides under the same relative path.
export default defineConfig({
  root: here,
  envDir: path.resolve(here, "../.."),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    phoneOverrides(renderer, path.resolve(here, "src/overrides")),
    react(),
    tailwindcss(),
    contentSecurityPolicyPlugin(),
  ],
  resolve: {
    alias: { "@": renderer, "~": path.resolve(here, "src") },
  },
  clearScreen: false,
  server: {
    port: 5180,
    strictPort: true,
    fs: { allow: [path.resolve(here, "../..")] },
  },
  build: {
    outDir: path.resolve(here, "dist"),
    emptyOutDir: true,
    target: "chrome111",
    chunkSizeWarningLimit: 4096,
  },
});
