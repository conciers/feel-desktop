import { SIGNER_WASM_BASE64 } from "../../../desktop/electron/signer";

// browser twin of apps/desktop/electron/crypto.ts, same wasm, no node apis
interface SignerExports {
  memory: WebAssembly.Memory;
  feel_alloc: (len: number) => number;
  feel_dealloc: (ptr: number, len: number) => void;
  feel_get_result_ptr: () => number;
  feel_get_result_len: () => number;
  feel_sign_cover_url: (ptr: number, len: number) => number;
  feel_sign_raw_payload: (ptr: number, len: number) => number;
  feel_sign_request: RequestSigner;
  feel_sign_monitor_request: RequestSigner;
}

type RequestSigner = (
  methodPtr: number,
  methodLen: number,
  pathPtr: number,
  pathLen: number,
  bodyPtr: number,
  bodyLen: number,
  timestamp: bigint,
  noncePtr: number,
  nonceLen: number,
) => number;

export interface SignInput {
  method: string;
  path: string;
  body?: string | null;
  timestamp?: number;
}

export interface Signed {
  signature: string;
  timestamp: number;
  nonce: string;
}

let clockOffsetMs = 0;

export function syncClock(dateHeaderOrMs: string | number): number {
  const serverMs =
    typeof dateHeaderOrMs === "number"
      ? dateHeaderOrMs
      : Date.parse(dateHeaderOrMs);
  if (Number.isFinite(serverMs) && serverMs > 0)
    clockOffsetMs = serverMs - Date.now();
  return clockOffsetMs;
}

export const clockOffset = () => clockOffsetMs;

let loading: Promise<SignerExports> | null = null;

function signer(): Promise<SignerExports> {
  loading ??= WebAssembly.instantiate(
    Uint8Array.from(atob(SIGNER_WASM_BASE64), (char) => char.charCodeAt(0)),
    {},
  ).then(({ instance }) => instance.exports as unknown as SignerExports);
  return loading;
}

/** copies the inputs into wasm memory, runs `sign` on them and reads the result */
function run(
  wasm: SignerExports,
  inputs: Uint8Array[],
  sign: (...pointers: number[]) => number,
): string {
  const pointers = inputs.map((bytes) => {
    const ptr = wasm.feel_alloc(bytes.length);
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return ptr;
  });
  try {
    const code = sign(...pointers);
    if (code !== 0) throw new Error(`signer failed with code ${code}`);
    const ptr = wasm.feel_get_result_ptr();
    const len = wasm.feel_get_result_len();
    return ptr && len
      ? new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, ptr, len))
      : "";
  } finally {
    pointers.forEach((ptr, i) => wasm.feel_dealloc(ptr, inputs[i]!.length));
  }
}

const utf8 = (value: string) => new TextEncoder().encode(value);

function createNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function signWith(
  which: "feel_sign_request" | "feel_sign_monitor_request",
  input: SignInput,
): Promise<Signed> {
  const wasm = await signer();
  const timestamp =
    input.timestamp ?? Math.floor((Date.now() + clockOffsetMs) / 1000);
  const nonce = createNonce();
  const parts = [input.method, input.path, input.body ?? "", nonce].map(utf8);
  const [method, path, body, nonceBytes] = parts as [
    Uint8Array,
    Uint8Array,
    Uint8Array,
    Uint8Array,
  ];
  const signature = run(wasm, parts, (methodPtr, pathPtr, bodyPtr, noncePtr) =>
    wasm[which](
      methodPtr!,
      method.length,
      pathPtr!,
      path.length,
      bodyPtr!,
      body.length,
      BigInt(timestamp),
      noncePtr!,
      nonceBytes.length,
    ),
  );
  return { signature, timestamp, nonce };
}

export const signRequest = (input: SignInput) =>
  signWith("feel_sign_request", input);

export const signMonitorRequest = (input: SignInput) =>
  signWith("feel_sign_monitor_request", input);

export async function signCoverUrl(payload: string): Promise<string> {
  const wasm = await signer();
  const bytes = utf8(payload);
  return run(wasm, [bytes], (ptr) =>
    wasm.feel_sign_cover_url(ptr!, bytes.length),
  );
}

export async function signRawPayload(
  payload: number[] | Uint8Array,
): Promise<string> {
  const wasm = await signer();
  const bytes = Uint8Array.from(payload);
  return run(wasm, [bytes], (ptr) =>
    wasm.feel_sign_raw_payload(ptr!, bytes.length),
  );
}
