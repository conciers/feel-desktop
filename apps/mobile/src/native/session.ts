import {
  AuthSessionCore,
  isStoredAuthSession,
  type SessionStorage,
} from "../../../desktop/electron/auth-session-core";
import { secureGet, secureSet } from "./host";
import { signRequest, syncClock } from "./signer";

function secureSession(key: string): SessionStorage {
  return {
    read: () => {
      try {
        const parsed: unknown = JSON.parse(secureGet(key) ?? "null");
        return isStoredAuthSession(parsed) ? parsed : null;
      } catch (error) {
        console.error("[auth] stored session is unreadable:", error);
        return null;
      }
    },
    write: (next) => secureSet(key, next ? JSON.stringify(next) : null),
  };
}

const deps = {
  // looked up on every call: the net proxy replaces window.fetch at startup
  fetch: async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    const signed = await signRequest({
      method: init.method ?? "POST",
      path: new URL(url).pathname,
      body: String(init.body ?? ""),
    });
    headers.set("x-feel-signature", signed.signature);
    headers.set("x-feel-timestamp", String(signed.timestamp));
    headers.set("x-feel-nonce", signed.nonce);
    return window.fetch(url, { ...init, headers });
  },
  syncClock,
};

export const feelSession = new AuthSessionCore(secureSession("feel"), deps);
export const youtubeSession = new AuthSessionCore(
  secureSession("youtube"),
  deps,
);
