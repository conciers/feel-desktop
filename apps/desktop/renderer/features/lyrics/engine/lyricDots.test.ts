import { it, expect } from "vitest";
import { setLyricDotsPlaying } from "./lyricDots";
it("runs only the sounding gap, freezes paused dots, and ignores inactive hover/scroll selection", () => {
  const element = document.createElement("div");
  element.innerHTML =
    '<div class="blyrics--instrumental blyrics--active" data-time="1" data-duration="3"></div><div class="blyrics--instrumental blyrics--active" data-time="10" data-duration="5"></div>';
  const [first, second] = element.querySelectorAll<HTMLElement>(
    ".blyrics--instrumental",
  );
  setLyricDotsPlaying(element, true, 2000);
  expect(first.dataset.feelDotsActive).toBe("true");
  expect(second.dataset.feelDotsActive).toBe("false");
  setLyricDotsPlaying(element, true, 6000);
  expect(first.dataset.feelDotsActive).toBe("false");
  expect(second.dataset.feelDotsActive).toBe("false");
  setLyricDotsPlaying(element, true, 11000);
  expect(second.dataset.feelDotsActive).toBe("true");
  setLyricDotsPlaying(element, false, 11000);
  expect(second.dataset.feelDotsActive).toBe("false");
  expect(element.style.getPropertyValue("--feel-dots-play-state")).toBe(
    "paused",
  );
});
