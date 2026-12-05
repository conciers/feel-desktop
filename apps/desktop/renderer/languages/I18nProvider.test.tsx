// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { I18nProvider, useTranslation } from "./I18nProvider";
import { UiText, useUiLabel } from "./UiText";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Example() {
  const { t, setLocale } = useTranslation();
  const label = useUiLabel();
  return (
    <>
      <button onClick={() => setLocale("ar")}>Arabic</button>
      <button onClick={() => setLocale("en")}>English</button>
      <p>{t("common.sidebar.home")}</p>
      <span>{label("Profile")}</span>
      <UiText id="5d12bd53552c" />
    </>
  );
}
describe("language switching", () => {
  let root: Root, element: HTMLDivElement;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("feel_locale", "en");
    element = document.createElement("div");
    document.body.append(element);
    root = createRoot(element);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    element.remove();
    localStorage.clear();
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
  });
  it("updates static and newer labels and switches direction without remounting the app", async () => {
    await act(async () =>
      root.render(
        <I18nProvider>
          <Example />
        </I18nProvider>,
      ),
    );
    const buttons = element.querySelectorAll("button");
    await act(async () => buttons[0].click());
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(element.querySelector("p")?.textContent).toBe("الرئيسية");
    expect(element.querySelector("span")?.textContent).toBe("الملف الشخصي");
    expect(localStorage.getItem("feel_locale")).toBe("ar");
    await act(async () => buttons[1].click());
    expect(document.documentElement.dir).toBe("ltr");
    expect(element.querySelector("p")?.textContent).toBe("Home");
  });
});
