import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import electron from "vite-plugin-electron/simple";
import path from "path";
import pkg from "./package.json" with { type: "json" };
import { contentSecurityPolicyPlugin } from "./vite.csp.ts";

export default defineConfig(({ command, mode }) => {
  if (command === "serve") {
    const devSigningSecret = loadEnv(
      mode,
      process.cwd(),
      "FEEL_",
    ).FEEL_DEV_SIGNING_SECRET;
    if (devSigningSecret)
      process.env.FEEL_DEV_SIGNING_SECRET = devSigningSecret;
  }

  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      react(),
      tailwindcss(),
      contentSecurityPolicyPlugin(),
      electron({
        main: {
          entry: "apps/desktop/electron/main.ts",
        },
        preload: {
          input: "apps/desktop/electron/preload.ts",
          vite: {
            build: {
              rollupOptions: {
                output: {
                  format: "cjs",
                  entryFileNames: "preload.cjs",
                },
              },
            },
          },
        },
      }),
    ],
    clearScreen: false,
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./apps/desktop/renderer"),
        "next/navigation": path.resolve(
          import.meta.dirname,
          "./apps/desktop/renderer/lib/navigation.tsx",
        ),
        "next/link": path.resolve(
          import.meta.dirname,
          "./apps/desktop/renderer/lib/navigation.tsx",
        ),
        "next/image": path.resolve(
          import.meta.dirname,
          "./apps/desktop/renderer/components/ui/AppImage.tsx",
        ),
      },
    },
    server: {
      port: 5173,
      strictPort: true,
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      chunkSizeWarningLimit: 2048,
    },
  };
});
