import { getAuthSession, getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import type { ConnectCommand, ConnectDevice } from "./types";

const DEVICE_ID_KEY = "feel_connect_device_id";

/** this phone's own entry, so it never offers itself as something to control */
export function ownDeviceId(): string {
  const stored = localStorage.getItem(DEVICE_ID_KEY);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(DEVICE_ID_KEY, created);
  return created;
}

export class ConnectError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getValidAccessToken();
  if (!token) throw new ConnectError("Sign in again to control devices.", 401);
  const response = await fetch(`${getApiBaseUrl()}/v1/connect/${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ConnectError(
      data?.message || "Could not reach your computer.",
      response.status,
    );
  return data as T;
}

/** `watch` makes that computer ("all" for every one) answer quickly for a while */
export async function fetchDevices(watch?: string): Promise<ConnectDevice[]> {
  const owner = getAuthSession()?.user?.id;
  if (!owner) return [];
  const { devices } = await request<{ devices: ConnectDevice[] }>(
    watch ? `devices?watch=${encodeURIComponent(watch)}` : "devices",
  );
  if (getAuthSession()?.user?.id !== owner) return [];
  const self = ownDeviceId();
  return devices.filter((device) => device.id !== self);
}

export function sendCommand(
  deviceId: string,
  command: ConnectCommand,
): Promise<{ id: number; accepted: boolean }> {
  return request(`devices/${encodeURIComponent(deviceId)}/commands`, {
    method: "POST",
    body: JSON.stringify({ requestId: crypto.randomUUID(), command }),
  });
}
