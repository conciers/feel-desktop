import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DialogSurfaceLayer } from "./DialogSurfaceLayer";

it("renders outside the app stacking context, tracks its anchor, and cleans up", async () => {
  let resized = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resized = callback; }
    observe() {}
    disconnect = disconnect;
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const anchor = createRef<HTMLDivElement>();
  try {
    await act(async () => root.render(<>
      <div ref={anchor} />
      <DialogSurfaceLayer active anchorRef={anchor}><button>Search result</button></DialogSurfaceLayer>
    </>));
    vi.spyOn(anchor.current!, "getBoundingClientRect").mockReturnValue({ left: 70, top: 80, width: 800, height: 500 } as DOMRect);
    act(() => resized());
    const button = Array.from(document.querySelectorAll("button")).find(x => x.textContent === "Search result")!;
    expect(host.contains(button)).toBe(false);
    expect(button.parentElement?.parentElement).toBe(document.body);
    expect(button.parentElement?.style.left).toBe("70px");
    expect(button.parentElement?.style.width).toBe("800px");
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
  expect(disconnect).toHaveBeenCalled();
});
