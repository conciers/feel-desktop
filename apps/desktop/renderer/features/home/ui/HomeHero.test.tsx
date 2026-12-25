import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeHero, type HomeHeroProps } from "./HomeHero";

describe("HomeHero", () => {
  let host: HTMLElement;
  let root: Root;
  const onPlay = vi.fn();
  const onTaste = vi.fn();
  const show = (props: Partial<HomeHeroProps>) =>
    act(async () =>
      root.render(
        <HomeHero
          greeting="Good morning"
          name="Maya"
          covers={[]}
          artists={[]}
          onPlay={onPlay}
          onTaste={onTaste}
          {...props}
        />,
      ),
    );

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("only greets when there is nothing to play yet", async () => {
    await show({});
    expect(host.textContent).toBe("Good morning, Maya");
  });

  it("holds the place of both cards while loading", async () => {
    await show({ loading: true });
    expect(host.querySelectorAll(".home-hero-wait")).toHaveLength(2);
  });

  it("plays the mix and the song's own mix", async () => {
    await show({
      covers: ["a.png", "b.png"],
      artists: ["Kestrel", "June Okada"],
      seed: { title: "Citrus Skies", artists: "June Okada", coverUrl: "c.png" },
    });
    host.querySelector<HTMLElement>(".home-hero-mix")!.click();
    host.querySelector<HTMLElement>(".home-hero-seed")!.click();
    expect(onPlay).toHaveBeenCalledOnce();
    expect(onTaste).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("Kestrel, June Okada");
  });
});
