import { create } from "zustand";
import { getAuthSession } from "@/shared/api/auth-session";
import {
  elsewhereChanged,
  installElsewhere,
} from "@/features/player/engine/elsewhere";
import {
  usePlayerStore,
  type PlayerState,
} from "@/features/player/store/playerStore";
import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import { showToast } from "@/shared/ui/Toast";
import {
  ConnectError,
  fetchDevices,
  ownDeviceId,
  sendCommand,
} from "./devices";
import {
  OptimisticRemote,
  positionAt,
  type RemotePatch,
  type RemoteSnapshot,
} from "./remotePlayer";
import { isLinked, isLinking, linkHooks, type LinkState } from "./link";
import type { ConnectCommand, ConnectDevice, RemoteState } from "./types";

/** "auto" follows whichever device is playing while this computer is not */
export type ConnectChoice = "auto" | "here" | (string & {});

interface ConnectState {
  devices: ConnectDevice[];
  loaded: boolean;
  choice: ConnectChoice;
  /** the device every play button acts on right now, null = this computer */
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

/** right after a click or while the device list is open */
const ACTIVE_MS = 600;
const ACTIVE_FOR_MS = 8_000;
const FOLLOW_MS = 1_000;
/** the window is open, but nobody is at the computer */
const LEFT_ALONE_MS = 4_000;
const AT_THE_COMPUTER_MS = 60_000;
const NEARBY_MS = 5_000;
const ALONE_MS = 10_000;
const HIDDEN_MS = 60_000;
/** the overlay can be open while the window is not */
const HIDDEN_FOLLOW_MS = 5_000;
/** without a click in between, an answer this fresh is good enough */
const FRESH_MS = 1_500;
/** two devices look for each other, see link.ts */
const LINKING_MS = 1_200;
const LOOK_MS = 1_500;
/** everybody here has a direct line, the server only knows who else is around */
const LINKED_MS = 10_000;
/** after opening the window the others are asked to be quick */
const GREET_MS = 20_000;
/** a running app reports at least every 15s, commands are refused after 30s */
const SILENT_MS = 28_000;
/** a device that was paused this long ago is not where the next song belongs */
const LET_GO_MS = 120_000;

const optimistic = new OptimisticRemote();
let timer: ReturnType<typeof setTimeout> | null = null;
let polling = false;
let pollAgain = false;
let activeUntil = 0;
let usedAt = 0;
let heardAt = 0;
let started = false;
let greetUntil = 0;

export const isPhone = (device: Pick<ConnectDevice, "platform">) =>
  device.platform === "android" || device.platform === "ios";

const plays = (status: string | undefined) =>
  status === "playing" || status === "loading";
const playsNow = (device: ConnectDevice) =>
  device.online !== false && plays(device.state.status);
const playsHere = () => plays(usePlayerStore.getState().status);

export function pickTarget(
  choice: ConnectChoice,
  devices: ConnectDevice[],
  current: string | null,
  playingHere: boolean,
  quietMs = 0,
): ConnectDevice | null {
  if (choice === "here") return null;
  const online = devices.filter((device) => device.online !== false);
  if (choice !== "auto")
    return online.find((device) => device.id === choice) ?? null;
  if (playingHere) return null;
  const playing = online.filter(playsNow);
  const followed = online.find((device) => device.id === current);
  if (!followed) return playing[0] ?? null;
  if (plays(followed.state.status)) return followed;
  // stay with a device that was just paused, the next click is usually play
  const stays = followed.state.track && quietMs < LET_GO_MS;
  return playing[0] ?? (stays ? followed : null);
}

/** the list keeps a closed device for two minutes */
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

function settle(devices: ConnectDevice[], wanted: ConnectChoice): void {
  const now = performance.now();
  const before = useConnectStore.getState();
  // "here" lets go of the device that plays, the next one is followed again
  let choice = wanted === "here" && !devices.some(playsNow) ? "auto" : wanted;
  let target = pickTarget(
    choice,
    devices,
    before.target?.id ?? null,
    playsHere(),
    now - heardAt,
  );
  if (choice !== "auto" && choice !== "here" && !target) {
    // the chosen device is gone, a dead play button helps nobody
    choice = "auto";
    if (before.target)
      showToast(`${before.target.name} is not connected anymore.`, "info", {
        description: "Music plays on this computer again.",
      });
    target = pickTarget(choice, devices, null, playsHere());
  }
  if (target?.id !== before.target?.id) {
    optimistic.reset();
    heardAt = now;
  }
  if (plays(target?.state.status)) heardAt = now;
  useConnectStore.setState({
    devices,
    choice,
    target,
    loaded: true,
    remote: target
      ? optimistic.receive(target.state, now, target.reportedAt)
      : null,
  });
}

let lookedAt = 0;
/** somebody may be waiting for an answer in the list of devices */
function look(): void {
  const now = performance.now();
  const { devices } = useConnectStore.getState();
  if (allLinked(devices)) return;
  if (!isLinking() && now - lookedAt < LOOK_MS) return;
  lookedAt = now;
  schedule(0);
}

/** a linked device says itself what it plays, no need to ask the server */
function hear(id: string, state: LinkState): void {
  const { devices, choice } = useConnectStore.getState();
  if (!devices.some((device) => device.id === id)) return;
  const reportedAt = performance.now();
  settle(
    devices.map((device) =>
      device.id === id
        ? {
            ...device,
            state: state as RemoteState,
            ageMs: 0,
            reportedAt,
            online: true,
          }
        : device,
    ),
    choice,
  );
}

/** somebody is there and nobody of them needs the server */
const allLinked = (devices: ConnectDevice[]) => {
  const there = devices.filter((device) => device.online);
  return there.length > 0 && there.every((device) => isLinked(device.id));
};

const atTheComputer = () =>
  document.hasFocus() && performance.now() - usedAt < AT_THE_COMPUTER_MS;

/** the app was just opened and has not reached everybody yet */
const isGreeting = (devices: ConnectDevice[]) =>
  performance.now() < greetUntil && !allLinked(devices);

async function poll(): Promise<void> {
  if (polling) {
    pollAgain = true;
    return;
  }
  polling = true;
  pollAgain = false;
  const {
    target: before,
    pickerOpen,
    devices: old,
  } = useConnectStore.getState();
  const greets = isGreeting(old);
  const linked = allLinked(old);
  const watch = !isWindowVisible()
    ? undefined
    : (pickerOpen && !linked) || greets
      ? "all"
      : before && atTheComputer() && !isLinked(before.id)
        ? before.id
        : undefined;
  try {
    const devices = await fetchDevices({ watch, maxAgeMs: FRESH_MS });
    const own = ownDeviceId();
    settle(
      markOnline(
        devices.filter((device) => device.id !== own),
        performance.now(),
      ),
      useConnectStore.getState().choice,
    );
    // found a device to follow, let it know right away so the first click is quick
    const { target } = useConnectStore.getState();
    if (target && target.id !== before?.id && atTheComputer()) pollAgain = true;
  } catch {
    // offline: keep what is on screen, the next round decides
  } finally {
    polling = false;
    schedule(pollAgain ? 0 : undefined);
  }
}

function pace(): number {
  const { target, pickerOpen, devices } = useConnectStore.getState();
  const online = devices.some((device) => device.online);
  if (isWindowVisible() && allLinked(devices)) return LINKED_MS;
  const active = pickerOpen || performance.now() < activeUntil;
  if (isWindowVisible() && active) return ACTIVE_MS;
  if (isLinking() || (online && isGreeting(devices))) return LINKING_MS;
  if (!isWindowVisible())
    return target && playsNow(target) ? HIDDEN_FOLLOW_MS : HIDDEN_MS;
  if (target) return atTheComputer() ? FOLLOW_MS : LEFT_ALONE_MS;
  return online ? NEARBY_MS : ALONE_MS;
}

function schedule(delay?: number): void {
  if (!started) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void poll(), delay ?? pace());
}

let shownView: {
  local: PlayerState;
  remote: RemoteSnapshot;
  view: PlayerState;
} | null = null;

/** the other device's player, shaped like this one's so every control can show it */
export function viewOf(local: PlayerState): PlayerState | null {
  const { remote } = useConnectStore.getState();
  if (!remote) return null;
  if (shownView?.local === local && shownView.remote === remote)
    return shownView.view;
  const { track, at: _at, ...state } = remote;
  const view: PlayerState = {
    ...local,
    ...state,
    currentTrack: track,
    playbackContext: null,
    playbackContextCover: null,
    error: null,
  };
  shownView = { local, remote, view };
  return view;
}

/** `routes` are the calls that go to the other device, see remoteEngine.ts */
export function startConnect(
  routes: Readonly<Record<string, unknown>>,
  showLyricsFor: (track: RemoteSnapshot["track"]) => void,
): void {
  if (started) return;
  started = true;
  installElsewhere({
    view: viewOf,
    positionMs: () => {
      const { remote } = useConnectStore.getState();
      return remote ? positionAt(remote, performance.now()) : 0;
    },
    routes,
  });
  useConnectStore.subscribe((state, previous) => {
    if (state.remote !== previous.remote) elsewhereChanged();
    // null brings back the lyrics of this computer's own song
    if (state.remote?.track?.id !== previous.remote?.track?.id)
      showLyricsFor(state.remote?.track ?? null);
  });
  linkHooks.look = look;
  linkHooks.onState = hear;
  linkHooks.onChange = () => schedule(0);
  const greet = () => {
    greetUntil = performance.now() + GREET_MS;
    schedule(0);
  };
  greet();
  onWindowVisibilityChange((visible) => visible && greet());
  const used = () => {
    const away = !atTheComputer();
    usedAt = performance.now();
    // back at the computer, show what the other device does right away
    if (away && useConnectStore.getState().target) schedule(0);
  };
  for (const event of ["pointermove", "pointerdown", "keydown", "wheel"])
    window.addEventListener(event, used, { passive: true, capture: true });
  let owner = getAuthSession()?.user?.id;
  window.addEventListener("auth:changed", () => {
    const next = getAuthSession()?.user?.id;
    if (next === owner) return;
    owner = next;
    useConnectStore.setState({ target: null });
    settle([], "auto");
    openDevicePicker(false);
    greet();
  });
  usePlayerStore.subscribe((state, previous) => {
    if (state.status === previous.status) return;
    const { choice, devices } = useConnectStore.getState();
    if (choice === "auto" && plays(state.status) !== plays(previous.status))
      settle(devices, choice);
  });
  setInterval(() => {
    const { target, remote } = useConnectStore.getState();
    if (target && remote?.status === "playing")
      useConnectStore.setState({ remote: optimistic.view(performance.now()) });
  }, 500);
}

export function openDevicePicker(open: boolean): void {
  if (useConnectStore.getState().pickerOpen === open) return;
  useConnectStore.setState({ pickerOpen: open });
  if (open) schedule(0);
}

export function chooseDevice(choice: ConnectChoice): void {
  settle(useConnectStore.getState().devices, choice);
  schedule(0);
}

/** sends a command to the device in control and shows its effect right away */
export async function controlRemote(
  command: ConnectCommand,
  patch: RemotePatch = {},
): Promise<boolean> {
  const { target } = useConnectStore.getState();
  if (!target) return false;
  const remote = optimistic.apply(patch, performance.now());
  useConnectStore.setState({ remote });
  try {
    await sendCommand(target.id, command);
    if (!isLinked(target.id)) {
      activeUntil = performance.now() + ACTIVE_FOR_MS;
      schedule(ACTIVE_MS);
    }
    return true;
  } catch (error) {
    if (useConnectStore.getState().target?.id === target.id) {
      optimistic.revert();
      useConnectStore.setState({ remote: optimistic.view(performance.now()) });
    }
    showToast(
      error instanceof ConnectError
        ? error.message
        : `Could not reach ${target.name}.`,
      "error",
      { id: "feel-device" },
    );
    schedule(0);
    return false;
  }
}
