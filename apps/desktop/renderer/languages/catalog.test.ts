import { describe, expect, it } from "vitest";
import { translations } from "./data";
import { flatten } from "./translator";
import { SUPPORTED_LOCALES } from "./locale";

const english = flatten(translations.en);
const slots = (value: string) => (value.match(/\{[^{}]+\}/g) ?? []).sort();
describe("translation catalogs", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s contains every interface key with intact placeholders",
    (locale) => {
      const catalog = flatten(translations[locale]);
      for (const [key, source] of Object.entries(english)) {
        expect(catalog[key], `${locale}:${key}`).toBeDefined();
        expect(catalog[key]?.trim(), `${locale}:${key}`).not.toBe("");
        expect(slots(catalog[key]), `${locale}:${key}`).toEqual(slots(source));
        expect(catalog[key], `${locale}:${key}`).not.toMatch(/ZXQ\d*QXZ/);
      }
    },
  );
});
