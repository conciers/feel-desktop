import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

const stripQuery = (id: string) => id.split("?")[0]!;

/** every file below `overridesDir`, as paths relative to it */
export function listOverrides(overridesDir: string): Set<string> {
  if (!fs.existsSync(overridesDir)) return new Set();
  return new Set(
    fs
      .readdirSync(overridesDir, { recursive: true, encoding: "utf8" })
      .filter(
        (file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file),
      )
      .map((file) => file.split(path.sep).join("/")),
  );
}

/**
 * Swaps a renderer module for the phone version when src/overrides holds a file
 * at the same relative path. An override may still import the module it
 * replaces, that one import resolves to the original.
 */
export function phoneOverrides(
  rendererDir: string,
  overridesDir: string,
): Plugin {
  let overrides = listOverrides(overridesDir);
  const locate = (source: string, importer: string | undefined) => {
    if (source.startsWith("@/")) return path.join(rendererDir, source.slice(2));
    if (source.startsWith(".") && importer)
      return path.resolve(path.dirname(stripQuery(importer)), source);
    // vite applies aliases before any plugin runs, "@/x" arrives resolved
    return source.startsWith(rendererDir) ? source : null;
  };
  return {
    name: "feel-phone-overrides",
    enforce: "pre",
    buildStart() {
      overrides = listOverrides(overridesDir);
      for (const file of overrides) {
        if (!fs.existsSync(path.join(rendererDir, file)))
          this.error(`src/overrides/${file} does not replace any desktop file`);
      }
    },
    configureServer(server) {
      const refresh = () => {
        overrides = listOverrides(overridesDir);
      };
      server.watcher.on("add", refresh).on("unlink", refresh);
    },
    resolveId(source, importer) {
      const target = locate(source, importer);
      if (!target) return null;
      const relative = path.relative(rendererDir, stripQuery(target));
      if (relative.startsWith("..")) return null;
      for (const extension of EXTENSIONS) {
        const file = (relative + extension).split(path.sep).join("/");
        if (!overrides.has(file)) continue;
        const replacement = path.join(overridesDir, file);
        if (importer && stripQuery(importer) === replacement) return null;
        return replacement;
      }
      return null;
    },
  };
}
