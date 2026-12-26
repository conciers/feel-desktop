import { getAuthSession, getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import { commandOverLink, freshen } from "./link";
import { withoutNotes } from "./notes";
import type { ConnectCommand, ConnectDevice } from "./types";

export class ConnectError extends Error {}

export const ownDeviceId = () => localStorage.getItem("feel_connect_device_id");

/** hears about every device before the notes in their queues are taken out */
export const connectHooks: { onDevices?: (devices: ConnectDevice[]) => void } =
  {};

async function request<T>(
  path: string,
  token: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}/v1/connect/${path}`, {
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ConnectError(data?.message || "Could not reach your device.");
  return data as T;
}

let latest: { owner: string; at: number; devices: ConnectDevice[] } | null =
  null;

/**
 * Every device of this account, this one as well. `watch` makes that device
 * ("all" for every one) answer quickly for a while. Two parts of the app look
 * at this list, an answer up to `maxAgeMs` old saves the second request.
 */
export async function fetchDevices({
  watch,
  maxAgeMs = 0,
}: { watch?: string; maxAgeMs?: number } = {}): Promise<ConnectDevice[]> {
  const owner = getAuthSession()?.user?.id;
  if (!owner) return [];
  const token = await getValidAccessToken();
  if (!token) throw new ConnectError("Sign in again to see your devices.");
  const old = latest ? Date.now() - latest.at : Infinity;
  // the clock of this computer can be set back
  const fresh = old >= 0 && old < maxAgeMs;
  if (latest?.owner === owner && !watch && fresh)
    return latest.devices.map((device) =>
      freshen({ ...device, ageMs: device.ageMs! + old }),
    );
  const answer = await request<{ devices: ConnectDevice[] }>(
    watch ? `devices?watch=${encodeURIComponent(watch)}` : "devices",
    token,
  );
  // signed out or somebody else signed in while the server answered
  if (getAuthSession()?.user?.id !== owner) return [];
  connectHooks.onDevices?.(answer.devices);
  const at = Date.now();
  const devices = answer.devices
    .filter((device) => Boolean(device.state))
    .map((device) => ({
      ...withoutNotes(device),
      ageMs: device.ageMs ?? Math.max(0, at - device.updatedAt),
    }));
  latest = { owner, at, devices };
  return devices.map(freshen);
}

let lastCommand: Promise<unknown> = Promise.resolve();

/** one after the other, or "clear the queue" could overtake the new song */
export function sendCommand(
  deviceId: string,
  command: ConnectCommand,
): Promise<void> {
  const sent = lastCommand.then(() => deliver(deviceId, command));
  lastCommand = sent.catch(() => {});
  return sent;
}

async function deliver(
  deviceId: string,
  command: ConnectCommand,
): Promise<void> {
  const direct = commandOverLink(deviceId, command);
  if (direct)
    return direct.catch((error: Error) => {
      throw new ConnectError(error.message);
    });
  const token = await getValidAccessToken();
  if (!token) throw new ConnectError("Sign in again to control devices.");
  await request(`devices/${encodeURIComponent(deviceId)}/commands`, token, {
    requestId: crypto.randomUUID(),
    command,
  });
}
