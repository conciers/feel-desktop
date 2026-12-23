import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: false,
    include: [
      "apps/desktop/renderer/**/*.test.ts",
      "apps/desktop/renderer/**/*.test.tsx",
      "apps/desktop/electron/**/*.test.ts",
      "apps/mobile/*.test.ts",
      "apps/mobile/src/**/*.test.{ts,tsx}",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "apps/desktop/renderer"),
      "~": path.resolve(import.meta.dirname, "apps/mobile/src"),
    },
  },
});
