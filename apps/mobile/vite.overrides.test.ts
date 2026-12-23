// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listOverrides, phoneOverrides } from "./vite.overrides";

describe("phone overrides", () => {
  let base: string;
  let renderer: string;
  let overrides: string;
  let resolve: (source: string, importer?: string) => string | null;

  const write = (dir: string, file: string) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, "");
    return target;
  };

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "feel-overrides-"));
    renderer = path.join(base, "renderer");
    overrides = path.join(base, "overrides");
    for (const file of ["ui/Player.tsx", "ui/Queue.tsx", "data/index.ts"])
      write(renderer, file);
    write(overrides, "ui/Player.tsx");
    write(overrides, "data/index.ts");
    write(overrides, "ui/Player.test.tsx");
    const plugin = phoneOverrides(renderer, overrides) as any;
    resolve = (source, importer) =>
      plugin.resolveId.call({}, source, importer) ?? null;
  });

  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it("lists source files, not tests", () => {
    expect([...listOverrides(overrides)].sort()).toEqual([
      "data/index.ts",
      "ui/Player.tsx",
    ]);
  });

  it("swaps a module however it is imported", () => {
    const phone = path.join(overrides, "ui/Player.tsx");
    expect(resolve("@/ui/Player")).toBe(phone);
    expect(resolve(path.join(renderer, "ui/Player"))).toBe(phone);
    expect(resolve("./Player", path.join(renderer, "ui/Queue.tsx"))).toBe(
      phone,
    );
    expect(resolve("@/data")).toBe(path.join(overrides, "data/index.ts"));
  });

  it("leaves everything else alone", () => {
    expect(resolve("@/ui/Queue")).toBeNull();
    expect(resolve("react", path.join(renderer, "ui/Queue.tsx"))).toBeNull();
    expect(resolve("../outside", path.join(renderer, "x.ts"))).toBeNull();
  });

  it("lets an override reach the module it replaces", () => {
    expect(
      resolve("@/ui/Player", path.join(overrides, "ui/Player.tsx")),
    ).toBeNull();
  });
});

describe("the overrides of this app", () => {
  it("each replace a file that still exists on the desktop", () => {
    const renderer = path.resolve(import.meta.dirname, "../desktop/renderer");
    const missing = [
      ...listOverrides(path.resolve(import.meta.dirname, "src/overrides")),
    ].filter((file) => !fs.existsSync(path.join(renderer, file)));
    expect(missing).toEqual([]);
  });
});
