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

/** right after a tap or while the device list is open */
const ACTIVE_MS = 1_500;
const ACTIVE_FOR_MS = 10_000;
const FOLLOW_MS = 3_000;
const LOOK_AROUND_MS = 15_000;
const HIDDEN_FOLLOW_MS = 30_000;
const HIDDEN_MS = 300_000;
/** a running app reports at least every 15s, commands are refused after 30s */
const SILENT_MS = 28_000;

const optimistic = new OptimisticRemote();
let timer: ReturnType<typeof setTimeout> | null = null;
let polling = false;
let pollAgain = false;
let activeUntil = 0;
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

/** the list keeps a closed computer for two minutes */
export function markOnline(
  devices: ConnectDevice[],
  now: number,
): ConnectDevice[] {
  return devices.map((device) => ({
    ...device,
    reportedAt: now - (device.ageMs ?? 0),
    online: (device.ageMs ?? 0) < SILENT_MS,
  }));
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
    remote: target
      ? optimistic.receive(target.state, performance.now(), target.reportedAt)
      : null,
  });
}

async function poll(): Promise<void> {
  if (polling) {
    pollAgain = true;
    return;
  }
  polling = true;
  pollAgain = false;
  const { target: before, pickerOpen } = useConnectStore.getState();
  const watch = !isWindowVisible()
    ? undefined
    : pickerOpen
      ? "all"
      : before?.id;
  try {
    const devices = getAuthSession() ? await fetchDevices(watch) : [];
    settle(
      markOnline(
        devices.filter((device) => Boolean(device.state)),
        performance.now(),
      ),
      useConnectStore.getState().choice,
    );
    // found a computer to follow, let it know right away so the first tap is quick
    const { target } = useConnectStore.getState();
    if (target && target.id !== before?.id && isWindowVisible())
      pollAgain = true;
  } catch {
    // offline: keep what is on screen, the next round decides
  } finally {
    polling = false;
    schedule(pollAgain ? 0 : undefined);
  }
}

function schedule(delay?: number): void {
  if (!started) return;
  if (timer) clearTimeout(timer);
  const { target, pickerOpen } = useConnectStore.getState();
  const active = pickerOpen || performance.now() < activeUntil;
  const wait = !isWindowVisible()
    ? target
      ? HIDDEN_FOLLOW_MS
      : HIDDEN_MS
    : active
      ? ACTIVE_MS
      : target
        ? FOLLOW_MS
        : LOOK_AROUND_MS;
  timer = setTimeout(() => void poll(), delay ?? wait);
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
    activeUntil = performance.now() + ACTIVE_FOR_MS;
    schedule(ACTIVE_MS);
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
