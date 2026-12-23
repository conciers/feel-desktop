// stands in for electron's ipcRenderer inside the hidden youtube page. kotlin
// injects window.FeelWorker there and calls window.__feelWorker.
type Handler = (event: unknown, payload: any) => void;

interface WorkerHost {
  /** channel and json payload, fire and forget */
  send(channel: string, json: string): void;
  /** the botguard interpreter, only from the two hosts google serves it on */
  loadInterpreter(callId: string, url: string): void;
}

declare global {
  interface Window {
    FeelWorker?: WorkerHost;
    __feelWorker?: {
      request: (request: unknown) => void;
      interpreter: (callId: string, source: string | null) => void;
    };
  }
}

const handlers = new Map<string, Handler>();
const loading = new Map<string, (source: string | null) => void>();
let nextCall = 1;

window.__feelWorker = {
  request: (request) => handlers.get("potoken:request")?.(null, request),
  interpreter: (callId, source) => {
    loading.get(callId)?.(source);
    loading.delete(callId);
  },
};

export const ipcRenderer = {
  on(channel: string, handler: Handler) {
    handlers.set(channel, handler);
  },
  send(channel: string, payload: unknown = null) {
    window.FeelWorker?.send(channel, JSON.stringify(payload));
  },
  invoke(channel: string, url: string): Promise<string> {
    if (channel !== "potoken:interpreter")
      return Promise.reject(new Error(`unknown channel ${channel}`));
    const callId = String(nextCall++);
    return new Promise((resolve, reject) => {
      loading.set(callId, (source) =>
        source === null
          ? reject(new Error("interpreter download failed"))
          : resolve(source),
      );
      window.FeelWorker?.loadInterpreter(callId, url);
    });
  },
};
