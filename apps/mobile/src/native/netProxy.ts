import { invoke, isNative, notify } from "./host";

// youtube and a few catalogues refuse browser origins. on the desktop electron
// rewrites those requests, on the phone the native side performs them: the
// request goes over the bridge, the answer is streamed back from this path.
const STREAM_PATH = "/_feel/net/";

interface NativeResponseHead {
  status: number;
  statusText?: string;
  headers: Record<string, string>;
  url?: string;
}

const NULL_BODY_STATUS = new Set([101, 204, 205, 304]);
let nextRequest = 1;

export function isProxied(url: URL, pageOrigin: string): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  return url.origin !== pageOrigin;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function proxyFetch(
  request: Request,
  pageFetch: typeof fetch,
): Promise<Response> {
  const { signal } = request;
  if (signal.aborted) throw signal.reason;
  const id = `${Date.now().toString(36)}-${nextRequest++}`;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? new Uint8Array(await request.arrayBuffer()) : null;
  const abort = () => notify("net.abort", { id });
  signal.addEventListener("abort", abort, { once: true });
  try {
    const head = await Promise.race([
      invoke<NativeResponseHead>("net.start", {
        id,
        url: request.url,
        method: request.method,
        headers: Object.fromEntries(request.headers),
        redirect: request.redirect,
        cache: request.cache,
        ...(body?.length ? { body: toBase64(body) } : {}),
      }).catch((error: unknown) => {
        // same error type a real fetch raises when the network is gone
        throw new TypeError(
          error instanceof Error ? error.message : "Failed to fetch",
        );
      }),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    const empty =
      NULL_BODY_STATUS.has(head.status) || request.method === "HEAD";
    const stream = empty
      ? null
      : (await pageFetch(STREAM_PATH + id, { signal, cache: "no-store" })).body;
    if (empty) abort();
    const headers = new Headers();
    for (const [name, value] of Object.entries(head.headers)) {
      try {
        headers.append(name, value);
      } catch {
        // a header the browser would refuse, nobody reads those
      }
    }
    const response = new Response(stream, {
      status: head.status,
      statusText: head.statusText ?? "",
      headers,
    });
    Object.defineProperty(response, "url", { value: head.url ?? request.url });
    return response;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    throw error;
  }
}

export function installNetProxy(): void {
  if (!isNative()) return;
  const pageFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    let url: URL;
    try {
      url = new URL(
        input instanceof Request ? input.url : input,
        location.href,
      );
    } catch {
      return pageFetch(input, init);
    }
    if (!isProxied(url, location.origin)) return pageFetch(input, init);
    // Request drops Origin and Referer on its own, the native side sets the
    // ones the host expects
    return proxyFetch(new Request(input, init), pageFetch);
  };
}
