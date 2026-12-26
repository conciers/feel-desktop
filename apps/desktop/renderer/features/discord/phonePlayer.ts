import { useEffect, useSyncExternalStore } from "react";
import { getAuthSession, getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import { toClientTrack } from "@/shared/api/track";
import type { PlayerState } from "@/features/player/engine/playerEngine";
import type { Track } from "@/shared/types";

/**
 * Discord only knows programs on this computer. Music played on the phone of
 * the same account would stay unseen, so while this computer is quiet its Rich
 * Presence shows what the phone plays. Phones report that to the server anyway,
 * see features/connect.
 */
export type ShownPlayer = Pick<
  PlayerState,
  "status" | "currentTrack" | "positionMs" | "durationMs"
>;

export interface ReportedPhone {
  id: string;
  platform: string;
  updatedAt: number;
  /** time since the phone reported, older servers only say when it was */
  ageMs?: number;
  state?: {
    status?: PlayerState["status"];
    track?: { id?: string } | null;
    positionMs?: number;
    durationMs?: number;
    rate?: number;
  };
}

interface PhonePlayer {
  deviceId: string;
  status: PlayerState["status"];
  track: Track;
  durationMs: number;
  /** where the song was at `at`, on this computer's clock */
  positionMs: number;
  at: number;
  rate: number;
}

/** a running app reports at least every 15s */
const SILENT_MS = 30_000;
/** between two songs this computer is quiet for a moment too */
const QUIET_MS = 1_000;
const PLAYING_MS = 4_000;
const NEARBY_MS = 4_000;
const ALONE_MS = 10_000;

export const isPlaying = (status: string | undefined) =>
  status === "playing" || status === "loading";

const ageOf = (device: ReportedPhone) =>
  device.ageMs ?? Math.max(0, Date.now() - device.updatedAt);

const isPhone = ({ platform }: ReportedPhone) =>
  platform === "android" || platform === "ios";

/** the phone that plays, or the one that was just paused */
export function pickPhone(
  devices: ReportedPhone[],
  shown: string | null,
): ReportedPhone | null {
  const phones = devices.filter(
    (device) =>
      isPhone(device) &&
      Boolean(device.state?.track?.id) &&
      ageOf(device) < SILENT_MS,
  );
  const playing = phones.filter((phone) => isPlaying(phone.state?.status));
  return (
    playing.find((phone) => phone.id === shown) ??
    playing[0] ??
    phones.find(
      (phone) => phone.id === shown && phone.state?.status === "paused",
    ) ??
    null
  );
}

let current: PhonePlayer | null = null;
const listeners = new Set<() => void>();

function show(next: PhonePlayer | null): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readPhone(phone: ReportedPhone, now: number): PhonePlayer {
  const state = phone.state!;
  const same = current?.track.id === state.track!.id;
  return {
    deviceId: phone.id,
    status: state.status!,
    track: same ? current!.track : toClientTrack(state.track),
    durationMs: state.durationMs ?? 0,
    positionMs: state.positionMs ?? 0,
    at: now - ageOf(phone),
    rate: state.rate || 1,
  };
}

/** asks once, answers how long to wait until the next time */
async function look(signal: AbortSignal): Promise<number> {
  const owner = getAuthSession()?.user?.id;
  const token = owner ? await getValidAccessToken() : null;
  if (!token) {
    if (!signal.aborted) show(null);
    return ALONE_MS;
  }
  const response = await fetch(`${getApiBaseUrl()}/v1/connect/devices`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) throw new Error(`devices: ${response.status}`);
  const { devices } = (await response.json()) as { devices: ReportedPhone[] };
  if (signal.aborted) return ALONE_MS;
  if (getAuthSession()?.user?.id !== owner) {
    show(null);
    return QUIET_MS;
  }
  const phone = pickPhone(devices, current?.deviceId ?? null);
  show(phone ? readPhone(phone, Date.now()) : null);
  if (isPlaying(phone?.state?.status)) return PLAYING_MS;
  return devices.some(isPhone) ? NEARBY_MS : ALONE_MS;
}

/** keeps an eye on the phones until the returned function is called */
export function watchPhones(): () => void {
  let controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const run = async () => {
    const { signal } = controller;
    let wait = NEARBY_MS;
    try {
      wait = await look(signal);
    } catch {
      // offline or the server is away: a phone that is silent for long is gone
      if (!signal.aborted && current && Date.now() - current.at > SILENT_MS)
        show(null);
    }
    if (!signal.aborted) timer = setTimeout(() => void run(), wait);
  };
  let owner = getAuthSession()?.user?.id;
  const onAuth = () => {
    // fresh tokens say the same, only another account matters
    const next = getAuthSession()?.user?.id;
    if (next === owner) return;
    owner = next;
    controller.abort();
    controller = new AbortController();
    clearTimeout(timer);
    show(null);
    timer = setTimeout(() => void run(), QUIET_MS);
  };
  window.addEventListener("auth:changed", onAuth);
  timer = setTimeout(() => void run(), QUIET_MS);
  return () => {
    window.removeEventListener("auth:changed", onAuth);
    clearTimeout(timer);
    controller.abort();
    show(null);
  };
}

/** this computer's player, or the phone's while this computer is quiet */
export function useShownPlayer(
  player: ShownPlayer,
  enabled: boolean,
): ShownPlayer {
  const watching = enabled && !isPlaying(player.status);
  useEffect(
    () =>
      watching && window.feelElectron?.discordUpdateState
        ? watchPhones()
        : undefined,
    [watching],
  );
  const phone = useSyncExternalStore(subscribe, () => current);
  if (!watching || !phone) return player;
  const moved =
    phone.status === "playing" ? (Date.now() - phone.at) * phone.rate : 0;
  const position = Math.max(0, phone.positionMs + moved);
  return {
    status: phone.status,
    currentTrack: phone.track,
    positionMs: Math.round(
      phone.durationMs > 0 ? Math.min(phone.durationMs, position) : position,
    ),
    durationMs: phone.durationMs,
  };
}
