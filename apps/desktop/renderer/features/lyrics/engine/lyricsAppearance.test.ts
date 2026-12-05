import { it, expect } from "vitest";
import {
  TEXT_STYLES,
  LYRIC_ANIMATIONS,
  cycleChoice,
  buildLyricsAppearance,
} from "./lyricsAppearance";
it("cycles every choice and treats the legacy smooth value as Default", () => {
  expect(cycleChoice(LYRIC_ANIMATIONS, "smooth")).toBe("Fade");
  expect(cycleChoice(TEXT_STYLES, "Scale")).toBe("Default");
  expect(cycleChoice(LYRIC_ANIMATIONS, "Zoom")).toBe("Default");
});
it("applies distinct real appearance effects and freezes only the looping animations", () => {
  const normal = buildLyricsAppearance(32, "Normal", "Default"),
    blur = buildLyricsAppearance(32, "Blur", "Blur", 4),
    flip = buildLyricsAppearance(32, "Shift", "3D Flip"),
    wave = buildLyricsAppearance(32, "Scale", "Wave");
  expect(normal).toContain("opacity:1");
  expect(blur).toContain("filter:blur(4px)");
  expect(blur).toContain("feel-line-blur .42s");
  expect(flip).toContain("translateX(-14px)");
  expect(flip).toContain("feel-line-flip .48s");
  expect(wave).toContain("scale(.92)");
  expect(wave).toContain(
    "animation-play-state:var(--feel-dots-play-state,paused)",
  );
  expect(flip).toContain("animation-play-state:running");
});
