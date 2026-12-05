import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import MenuSelect from "./MenuSelect";
it("uses a glass custom menu, supports keyboard navigation, updates selection and closes with Escape", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const parentEscape = vi.fn();
  window.addEventListener("keydown", parentEscape);
  function Harness() {
    const [value, setValue] = useState("first");
    return (
      <>
        <MenuSelect
          aria-label="Choice"
          options={[
            { value: "first", label: "First" },
            { value: "second", label: "Second" },
          ]}
          value={value}
          onChange={setValue}
        />
        <output>{value}</output>
      </>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    const trigger = container.querySelector("button")!;
    await act(async () => trigger.click());
    await vi.waitFor(() =>
      expect(document.querySelector('[role="menu"]')).not.toBeNull(),
    );
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu.className).toContain("backdrop-blur-[60px]");
    const options = Array.from(
      menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    );
    await act(async () => {
      options[0].focus();
      options[0].dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(options[1]);
    await act(async () => options[1].click());
    expect(container.querySelector("output")?.textContent).toBe("second");
    await act(async () => trigger.click());
    await act(async () =>
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(parentEscape).not.toHaveBeenCalled();
    expect(container.querySelector("select")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    window.removeEventListener("keydown", parentEscape);
  }
});
