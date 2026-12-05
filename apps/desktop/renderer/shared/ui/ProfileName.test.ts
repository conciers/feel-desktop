import { expect, it } from "vitest";
import {
  normalizeNameEffect,
  PROFILE_EFFECTS,
  storedNameEffect,
} from "./ProfileName";

it("round-trips every new effect through the existing profile API identifiers", () => {
  const supported = new Set([
    "none",
    "shimmer",
    "gradient",
    "animated",
    "neon",
    "cartoon",
    "highlight",
    "3d",
    "retro",
  ]);
  for (const effect of PROFILE_EFFECTS) {
    expect(supported.has(storedNameEffect(effect))).toBe(true);
    expect(normalizeNameEffect(storedNameEffect(effect))).toBe(effect);
  }
});
it("upgrades saved legacy effects and falls back for invalid names", () => {
  expect(normalizeNameEffect("animated")).toBe("shimmer");
  expect(normalizeNameEffect("neon")).toBe("soft-glow");
  expect(normalizeNameEffect("unknown")).toBe("none");
});
