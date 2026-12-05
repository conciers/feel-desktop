import type { FeelElectronApi } from "../electron/preload";

declare global {
  interface Window {
    feelElectron?: FeelElectronApi;
  }
}

export {};
