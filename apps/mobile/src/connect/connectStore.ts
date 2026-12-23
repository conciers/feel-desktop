import { create } from "zustand";
import { getAuthSession } from "@/shared/api/auth-session";
import { usePlayerStore } from "@/features/player/store/playerStore";
import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import { showToast } from "@/shared/ui/Toast";
import { fetchDevices, sendCommand, ConnectError } from "./api";
import {
  OptimisticRemote,
  type RemotePatch,
  type RemoteSnapshot,
} from "./remotePlayer";
import type { ConnectCommand, ConnectDevice } from "./types";

/** "auto" follows whichever computer is playing while this phone is not */
export type ConnectChoice = "auto" | "phone" | (string & {});

interface ConnectState {
  devices: ConnectDevice[];
  loaded: boolean;
  choice: ConnectChoice;
  /** the computer every play button acts on right now, null = this phone */
  target: ConnectDevice | null;
  remote: RemoteSnapshot | null;
  pickerOpen: boolean;
}

export const useConnectStore = create<ConnectState>(() => ({
  devices: [],
  loaded: false,
  choice: "auto",
  target: null,
  remote: null,
  pickerOpen: false,
}));

const FOLLOW_MS = 1_500;
const LOOK_AROUND_MS = 5_000;
const HIDDEN_MS = 30_000;
/** a running app refreshes its entry at least every 5s */
const SILENT_MS = 14_000;

const optimistic = new OptimisticRemote();
let timer: ReturnType<typeof setTimeout> | null = null;
let polling = false;
let started = false;

export const isPhone = (device: Pick<ConnectDevice, "platform">) =>
  device.platform === "android" || device.platform === "ios";

export function pickTarget(
  choice: ConnectChoice,
  devices: ConnectDevice[],
  current: string | null,
  phoneIsPlaying: boolean,
): ConnectDevice | null {
  if (choice === "phone") return null;
  if (choice !== "auto")
    return devices.find((device) => device.id === choice) ?? null;
  if (phoneIsPlaying) return null;
  const computers = devices.filter(
    (device) => !isPhone(device) && device.online !== false,
  );
  const playing = (device: ConnectDevice) =>
    device.state.status === "playing" || device.state.status === "loading";
  const followed = computers.find((device) => device.id === current);
  // stay with a computer that was just paused, the next tap is usually play
  if (followed?.state.track && !computers.some(playing)) return followed;
  if (followed && playing(followed)) return followed;
  return computers.find(playing) ?? null;
}

const lastSeen = new Map<string, { updatedAt: number; at: number }>();

/**
 * The list keeps a closed computer for two minutes. Its timestamp stops moving
 * though, which tells it apart without comparing this phone's clock to a server.
 */
export function markOnline(
  devices: ConnectDevice[],
  now: number,
): ConnectDevice[] {
  return devices.map((device) => {
    const seen = lastSeen.get(device.id);
    if (seen?.updatedAt !== device.updatedAt) {
      lastSeen.set(device.id, { updatedAt: device.updatedAt, at: now });
      return { ...device, online: true };
    }
    return { ...device, online: now - seen.at < SILENT_MS };
  });
}

const phoneIsPlaying = () => {
  const { status } = usePlayerStore.getState();
  return status === "playing" || status === "loading";
};

function settle(devices: ConnectDevice[], choice: ConnectChoice): void {
  const previous = useConnectStore.getState().target;
  const target = pickTarget(
    choice,
    devices,
    previous?.id ?? null,
    phoneIsPlaying(),
  );
  if (target?.id !== previous?.id) optimistic.reset();
  useConnectStore.setState({
    devices,
    choice,
    target,
    loaded: true,
    remote: target ? optimistic.receive(target.state, performance.now()) : null,
  });
}

async function poll(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    const devices = getAuthSession() ? await fetchDevices() : [];
    settle(
      markOnline(
        devices.filter((device) => Boolean(device.state)),
        performance.now(),
      ),
      useConnectStore.getState().choice,
    );
  } catch {
    // offline: keep what is on screen, the next round decides
  } finally {
    polling = false;
    schedule();
  }
}

function schedule(delay?: number): void {
  if (!started) return;
  if (timer) clearTimeout(timer);
  const { target, pickerOpen } = useConnectStore.getState();
  timer = setTimeout(
    () => void poll(),
    delay ??
      (!isWindowVisible()
        ? HIDDEN_MS
        : target || pickerOpen
          ? FOLLOW_MS
          : LOOK_AROUND_MS),
  );
}

export function startConnect(): void {
  if (started) return;
  started = true;
  onWindowVisibilityChange((visible) => visible && schedule(0));
  window.addEventListener("auth:changed", () => {
    if (!getAuthSession()) settle([], "auto");
    schedule(0);
  });
  usePlayerStore.subscribe((state, previous) => {
    if (state.status === previous.status) return;
    const { choice, devices } = useConnectStore.getState();
    if (choice === "auto") settle(devices, choice);
  });
  setInterval(() => {
    const { target, remote } = useConnectStore.getState();
    if (target && remote?.status === "playing" && isWindowVisible())
      useConnectStore.setState({ remote: optimistic.view(performance.now()) });
  }, 500);
  schedule(0);
}

export function openDevicePicker(open: boolean): void {
  useConnectStore.setState({ pickerOpen: open });
  if (open) schedule(0);
}

export function chooseDevice(choice: ConnectChoice): void {
  settle(useConnectStore.getState().devices, choice);
  schedule(0);
}

/** sends a command to the computer in control and shows its effect right away */
export async function controlRemote(
  command: ConnectCommand,
  patch: RemotePatch = {},
): Promise<void> {
  const { target } = useConnectStore.getState();
  if (!target) return;
  const remote = optimistic.apply(patch, performance.now());
  useConnectStore.setState({ remote });
  try {
    await sendCommand(target.id, command);
    schedule(FOLLOW_MS);
  } catch (error) {
    optimistic.revert();
    useConnectStore.setState({ remote: optimistic.view(performance.now()) });
    showToast(
      error instanceof ConnectError
        ? error.message
        : `Could not reach ${target.name}.`,
      "error",
    );
    schedule(0);
  }
}
