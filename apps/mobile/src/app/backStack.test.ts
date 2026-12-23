import { describe, expect, it, vi } from "vitest";
import { goBack, pushBack, setBackFallback } from "./backStack";

describe("back gesture", () => {
  it("closes the newest layer first, then goes back a page", () => {
    const sheet = vi.fn();
    const menu = vi.fn();
    const page = vi.fn(() => true);
    const removeFallback = setBackFallback(page);
    const closeSheet = pushBack(sheet);
    const closeMenu = pushBack(menu);

    expect(goBack()).toBe(true);
    expect(menu).toHaveBeenCalledOnce();
    expect(sheet).not.toHaveBeenCalled();
    closeMenu();
    goBack();
    expect(sheet).toHaveBeenCalledOnce();
    closeSheet();
    expect(goBack()).toBe(true);
    expect(page).toHaveBeenCalledOnce();

    removeFallback();
    expect(goBack()).toBe(false);
  });
});
