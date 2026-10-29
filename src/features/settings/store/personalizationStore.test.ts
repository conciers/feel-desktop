import { beforeEach, describe, expect, it } from "vitest";
import { usePersonalization } from "./personalizationStore";

describe("transparent player preferences", () => {
  beforeEach(() => { localStorage.clear(); usePersonalization.getState().reset(); });
  it("migrates the opaque default while preserving other preferences", async () => {
    localStorage.setItem("feel_personalization_v1", JSON.stringify({ version: 0, state: { playerOpacity: 95, playerRadius: 14, overlayFont: 16 } }));
    await usePersonalization.persist.rehydrate();
    expect(usePersonalization.getState()).toMatchObject({ playerOpacity: 20, playerRadius: 14, overlayFont: 16 });
  });
  it("preserves opacity explicitly changed after migration", async () => {
    usePersonalization.getState().patch({ playerOpacity: 35 });
    await usePersonalization.persist.rehydrate();
    expect(usePersonalization.getState().playerOpacity).toBe(35);
  });
});
