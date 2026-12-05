import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: false,
    include: ["apps/desktop/renderer/**/*.test.ts", "apps/desktop/renderer/**/*.test.tsx", "apps/desktop/electron/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "apps/desktop/renderer"),
    },
  },
});
