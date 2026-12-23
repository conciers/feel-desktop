// the kotlin side of the app, injected as window.FeelNative before the page
// starts. every method takes and returns plain strings. anything slow goes
// through invoke() and answers later through window.__feel.
export interface FeelNativeHost {
  /** json: {@link DeviceInfo} */
  deviceInfo(): string;
  /** encrypted storage, synchronous so the first frame already knows the account */
  secureGet(key: string): string | null;
  secureSet(key: string, value: string | null): void;
  invoke(callId: string, method: string, argsJson: string): void;
}

export interface DeviceInfo {
  platform: string;
  name: string;
  appVersion: string;
  /** feel:// link that started the app, if any */
  launchLink?: string;
  insets?: { top: number; bottom: number; keyboard: number };
}

interface NativeCallbacks {
  resolve: (callId: string, value: unknown) => void;
  reject: (callId: string, message: string) => void;
  emit: (event: string, payload: unknown) => void;
}

declare global {
  interface Window {
    FeelNative?: FeelNativeHost;
    __feel?: NativeCallbacks;
  }
}

type Listener = (payload: any) => void;

const pending = new Map<
  string,
  { resolve: (value: any) => void; reject: (error: Error) => void }
>();
const listeners = new Map<string, Set<Listener>>();
let nextCall = 1;

const settle = (callId: string) => {
  const entry = pending.get(callId);
  pending.delete(callId);
  return entry;
};

if (typeof window !== "undefined") {
  window.__feel = {
    resolve: (callId, value) => settle(callId)?.resolve(value),
    reject: (callId, message) => settle(callId)?.reject(new Error(message)),
    emit: (event, payload) => {
      for (const listener of listeners.get(event) ?? []) listener(payload);
    },
  };
}

export const nativeHost = (): FeelNativeHost | null =>
  typeof window === "undefined" ? null : (window.FeelNative ?? null);

export const isNative = (): boolean => nativeHost() !== null;

export function invoke<T = unknown>(
  method: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const host = nativeHost();
  if (!host) return Promise.reject(new Error(`${method} needs the phone app.`));
  const callId = String(nextCall++);
  return new Promise<T>((resolve, reject) => {
    pending.set(callId, { resolve, reject });
    try {
      host.invoke(callId, method, JSON.stringify(args));
    } catch (error) {
      pending.delete(callId);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/** fire and forget, for calls whose failure changes nothing on screen */
export function notify(method: string, args?: Record<string, unknown>): void {
  if (isNative()) void invoke(method, args).catch(() => {});
}

export function onNative(event: string, listener: Listener): () => void {
  const set = listeners.get(event) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(event, set);
  return () => set.delete(listener);
}

const DEV_PREFIX = "feel_dev_secure:";

// a plain browser has no keystore. that only happens while developing the ui.
export function secureGet(key: string): string | null {
  const host = nativeHost();
  if (host) return host.secureGet(key);
  return localStorage.getItem(DEV_PREFIX + key);
}

export function secureSet(key: string, value: string | null): void {
  const host = nativeHost();
  if (host) host.secureSet(key, value);
  else if (value === null) localStorage.removeItem(DEV_PREFIX + key);
  else localStorage.setItem(DEV_PREFIX + key, value);
}

let info: DeviceInfo | null = null;

export function deviceInfo(): DeviceInfo {
  if (info) return info;
  const host = nativeHost();
  info = host
    ? (JSON.parse(host.deviceInfo()) as DeviceInfo)
    : { platform: "web", name: "Feel on this phone", appVersion: "" };
  return info;
}
