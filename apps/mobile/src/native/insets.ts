import { deviceInfo, notify, onNative } from "./host";

export interface Insets {
  top: number;
  bottom: number;
  keyboard: number;
}

function apply(insets: Partial<Insets>): void {
  const root = document.documentElement;
  if (insets.top !== undefined)
    root.style.setProperty("--native-top", `${insets.top}px`);
  if (insets.bottom !== undefined)
    root.style.setProperty("--native-bottom", `${insets.bottom}px`);
  if (insets.keyboard !== undefined) {
    root.style.setProperty("--keyboard", `${insets.keyboard}px`);
    root.toggleAttribute("data-keyboard", insets.keyboard > 0);
  }
}

/** status bar, gesture bar and keyboard sizes, in css pixels */
export function installInsets(): void {
  const { insets } = deviceInfo();
  if (insets) apply(insets);
  onNative("insets", apply);
}

/** dark status bar icons on the light theme, light ones on the dark theme */
export function installSystemBars(): void {
  const root = document.documentElement;
  let sent: boolean | null = null;
  const sync = () => {
    const light = root.getAttribute("data-theme") === "light";
    if (light === sent) return;
    sent = light;
    notify("theme", { light });
  };
  sync();
  new MutationObserver(sync).observe(root, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
}
