import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeelNativeHost } from "./host";
import { installNetProxy, isProxied, toBase64 } from "./netProxy";

type Answer = (callId: string, method: string, args: any) => void;

describe("net proxy", () => {
  const realFetch = window.fetch;
  let pageFetch: ReturnType<typeof vi.fn>;
  let calls: Array<{ method: string; args: any }>;
  let answer: Answer;

  beforeEach(() => {
    calls = [];
    answer = (callId, method) => {
      if (method === "net.start")
        window.__feel!.resolve(callId, {
          status: 201,
          statusText: "Created",
          headers: { "content-type": "application/json", "bad header": "x" },
          url: "https://music.youtube.com/final",
        });
    };
    const host: Partial<FeelNativeHost> = {
      invoke: (callId, method, json) => {
        const args = JSON.parse(json);
        calls.push({ method, args });
        queueMicrotask(() => answer(callId, method, args));
      },
    };
    window.FeelNative = host as FeelNativeHost;
    pageFetch = vi.fn(async () => new Response('{"ok":true}'));
    window.fetch = pageFetch as unknown as typeof fetch;
    installNetProxy();
  });

  afterEach(() => {
    delete window.FeelNative;
    window.fetch = realFetch;
  });

  it("only takes over requests that leave the app", () => {
    const origin = "https://localhost";
    expect(isProxied(new URL("https://localhost/assets/a.js"), origin)).toBe(
      false,
    );
    expect(isProxied(new URL("blob:https://localhost/x"), origin)).toBe(false);
    expect(isProxied(new URL("https://api.tryfeel.fun/v1"), origin)).toBe(true);
  });

  it("sends the request over the bridge and streams the body back", async () => {
    const response = await fetch("https://music.youtube.com/youtubei/v1/next", {
      method: "POST",
      headers: { "x-feel-user-agent": "tv" },
      body: "hé",
    });
    const { args } = calls[0]!;
    expect(args).toMatchObject({
      method: "POST",
      url: "https://music.youtube.com/youtubei/v1/next",
      headers: { "x-feel-user-agent": "tv" },
      body: toBase64(new TextEncoder().encode("hé")),
    });
    expect(pageFetch.mock.calls[0]![0]).toBe(`/_feel/net/${args.id}`);
    expect(response.status).toBe(201);
    expect(response.url).toBe("https://music.youtube.com/final");
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ ok: true });
  });

  it("does not ask for a body that cannot exist", async () => {
    answer = (callId, method) =>
      method === "net.start" &&
      window.__feel!.resolve(callId, { status: 204, headers: {} });
    const response = await fetch("https://api.tryfeel.fun/v1/x", {
      method: "DELETE",
    });
    expect(response.status).toBe(204);
    expect(pageFetch).not.toHaveBeenCalled();
    expect(calls.map((call) => call.method)).toContain("net.abort");
  });

  it("fails like a real fetch when the network is gone", async () => {
    answer = (callId) => window.__feel!.reject(callId, "no route to host");
    await expect(fetch("https://api.tryfeel.fun/v1")).rejects.toBeInstanceOf(
      TypeError,
    );
  });

  it("cancels the native request", async () => {
    answer = () => {};
    const controller = new AbortController();
    const request = fetch("https://api.tryfeel.fun/v1", {
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    expect(calls[1]).toEqual({
      method: "net.abort",
      args: { id: calls[0]!.args.id },
    });
  });
});
