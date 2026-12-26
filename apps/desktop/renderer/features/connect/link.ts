/**
 * A direct line between two devices of the same account. The server only knows
 * what a device says when it asks, every few seconds at best. Two running apps
 * use it once to find each other, through the notes in their reports (see
 * accountSync.ts), and talk to each other from then on. Where no direct line
 * is possible everything goes through the server like before.
 */
export interface LinkState {
  status?: string;
  track?: { id: string } | null;
  queue?: unknown[];
  [key: string]: unknown;
}

export interface LinkHost {
  id: () => string;
  /** what plays here, the queue only counts as new when it is another array */
  state: () => LinkState;
  watch: (listener: () => void) => () => void;
  execute: (command: { type: string; payload?: any }) => Promise<void>;
  /** the song may be wanted here in a moment */
  prepare: (track: any) => void;
  /** something new in the notes, the others should get it at once */
  tell: () => void;
}

interface Signal {
  kind: "offer" | "answer";
  sid: string;
  sdp: string;
}
export interface LinkNote {
  v: 1;
  /** another one after every start of the app */
  run: string;
  /** another one when the app was asleep, its old lines are dead */
  wake: number;
  to?: Record<string, Signal>;
}

interface Line {
  id: string;
  sid: string;
  run: string;
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  signal: Signal | null;
  joined: boolean;
  open: boolean;
  timeout?: ReturnType<typeof setTimeout>;
  heardAt: number;
  state: LinkState | null;
  sentQueue: unknown;
  waiting: Map<number, (error?: string) => void>;
}

/** they only tell a device its own address outside, nothing goes through them */
const STUN = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];
const GATHER_MS = 1_200;
const MEET_MS = 25_000;
const RETRY_MS = [15_000, 60_000, 300_000];
const BEAT_MS = 2_000;
const DEAD_MS = 7_000;
const ANSWER_MS = 3_000;
/** a slider sends many changes, one state in this time says it all */
const PUSH_MS = 60;
/** offers to a device that went away meanwhile are wasted */
const AWAKE_MS = 13_000;
const MOST_LINES = 4;
const MOST_CHARS = 200_000;

export const linkHooks: {
  /** a linked device says what it plays */
  onState?: (id: string, state: LinkState) => void;
  /** a line opened or closed */
  onChange?: (id: string) => void;
  /** the answer of the other device is in the list, ask for it now */
  look?: () => void;
} = {};

const lines = new Map<string, Line>();
const handled = new Set<string>();
const failures = new Map<string, { count: number; until: number }>();
const wakes = new Map<string, number>();
const leftAt = new Map<string, number>();
const run = crypto.randomUUID();
let wake = Date.now();
let host: LinkHost | null = null;
let commands = 0;
let pushing: ReturnType<typeof setTimeout> | undefined;

const supported = () => typeof RTCPeerConnection === "function";
const lineTo = (id: string) => {
  const line = lines.get(id);
  return line?.open ? line : null;
};

export const isLinked = (id: string): boolean => lineTo(id) !== null;
/** two devices are about to find each other, the list should be read often */
export const isLinking = (): boolean =>
  [...lines.values()].some((line) => !line.open);

function drop(line: Line, failed: boolean): void {
  if (lines.get(line.id) !== line) return;
  lines.delete(line.id);
  clearTimeout(line.timeout);
  for (const done of line.waiting.values()) done("The connection was lost.");
  line.waiting.clear();
  if (line.channel) {
    line.channel.onclose = line.channel.onmessage = null;
    line.channel.close();
  }
  line.pc.onconnectionstatechange = null;
  line.pc.close();
  if (failed) {
    const count = (failures.get(line.id)?.count ?? 0) + 1;
    const wait = RETRY_MS[Math.min(count, RETRY_MS.length) - 1]!;
    failures.set(line.id, { count, until: Date.now() + wait });
  }
  if (line.open) linkHooks.onChange?.(line.id);
}

function send(line: Line, message: object): boolean {
  if (line.channel?.readyState !== "open") return false;
  const text = JSON.stringify(message);
  if (text.length > MOST_CHARS) return false;
  try {
    line.channel.send(text);
    return true;
  } catch {
    return false;
  }
}

function push(line: Line): void {
  if (!host) return;
  const { queue, ...state } = host.state();
  const known = line.sentQueue === queue;
  if (send(line, { t: "state", state: known ? state : { ...state, queue } }))
    line.sentQueue = queue;
}

function pushAll(): void {
  pushing ??= setTimeout(() => {
    pushing = undefined;
    for (const line of lines.values()) if (line.open) push(line);
  }, PUSH_MS);
}

async function hear(line: Line, text: unknown): Promise<void> {
  line.heardAt = Date.now();
  let message: any;
  try {
    message = JSON.parse(String(text));
  } catch {
    return;
  }
  if (message.t === "state" && message.state) {
    const queue = message.state.queue ?? line.state?.queue ?? [];
    line.state = { ...message.state, queue };
    linkHooks.onState?.(line.id, line.state!);
  } else if (message.t === "command" && host) {
    let error: string | undefined;
    try {
      await host.execute(message.command);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Command failed";
    }
    push(line);
    send(line, { t: "done", id: message.id, error });
  } else if (message.t === "done") {
    line.waiting.get(message.id)?.(message.error);
  } else if (message.t === "prepare") host?.prepare(message.track);
  else if (message.t === "bye") {
    leftAt.set(line.id, Date.now());
    drop(line, false);
  }
}

function useChannel(line: Line, channel: RTCDataChannel): void {
  line.channel = channel;
  const opened = () => {
    if (lines.get(line.id) !== line || line.open) return;
    clearTimeout(line.timeout);
    line.open = true;
    line.signal = null;
    line.heardAt = Date.now();
    failures.delete(line.id);
    leftAt.delete(line.id);
    push(line);
    linkHooks.onChange?.(line.id);
  };
  channel.onopen = opened;
  channel.onmessage = ({ data }) => void hear(line, data);
  channel.onclose = () => drop(line, !line.open);
  if (channel.readyState === "open") opened();
}

function newLine(id: string, sid: string, otherRun: string): Line {
  const pc = new RTCPeerConnection({ iceServers: STUN });
  const line: Line = {
    id,
    sid,
    run: otherRun,
    pc,
    channel: null,
    signal: null,
    joined: false,
    open: false,
    heardAt: 0,
    state: null,
    sentQueue: undefined,
    waiting: new Map(),
  };
  lines.set(id, line);
  line.timeout = setTimeout(() => drop(line, true), MEET_MS);
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") drop(line, !line.open);
  };
  return line;
}

/** the whole description at once, a second round through the server costs more */
async function gathered(pc: RTCPeerConnection): Promise<string> {
  if (pc.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      setTimeout(resolve, GATHER_MS);
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") resolve();
      });
    });
  return pc.localDescription!.sdp;
}

async function publish(line: Line, kind: Signal["kind"]): Promise<void> {
  const sdp = await gathered(line.pc);
  if (lines.get(line.id) !== line) return;
  line.signal = { kind, sid: line.sid, sdp };
  host?.tell();
  linkHooks.look?.();
}

async function offer(id: string, otherRun: string): Promise<void> {
  const line = newLine(id, crypto.randomUUID(), otherRun);
  try {
    useChannel(line, line.pc.createDataChannel("feel"));
    await line.pc.setLocalDescription();
    await publish(line, "offer");
  } catch {
    drop(line, true);
  }
}

async function answer(id: string, note: LinkNote, from: Signal) {
  const line = newLine(id, from.sid, note.run);
  line.pc.ondatachannel = ({ channel }) => useChannel(line, channel);
  try {
    line.joined = true;
    await line.pc.setRemoteDescription({ type: "offer", sdp: from.sdp });
    await line.pc.setLocalDescription();
    await publish(line, "answer");
  } catch {
    drop(line, true);
  }
}

/** what the others need to know to reach this device */
export function describeLink(): LinkNote | null {
  if (!host || !supported()) return null;
  const to: Record<string, Signal> = {};
  for (const line of lines.values())
    if (line.signal && !line.open) to[line.id] = line.signal;
  return { v: 1, run, wake, ...(Object.keys(to).length ? { to } : {}) };
}

/** the note another device had in its report */
export function receiveLink(id: string, note: LinkNote, ageMs: number): void {
  if (!host || !supported() || note?.v !== 1 || ageMs > AWAKE_MS) return;
  const own = host.id();
  if (wakes.get(id) !== note.wake) {
    wakes.set(id, note.wake);
    failures.delete(id);
  }
  let line = lines.get(id);
  if (line && line.run !== note.run) {
    drop(line, false);
    line = undefined;
  }
  const signal = note.to?.[own];
  // one of the two has to start, both know which
  if (own < id) {
    if (line) {
      if (signal?.kind !== "answer" || signal.sid !== line.sid || line.joined)
        return;
      line.joined = true;
      const { pc } = line;
      const joining = line;
      void pc
        .setRemoteDescription({ type: "answer", sdp: signal.sdp })
        .catch(() => drop(joining, true));
      return;
    }
    if (lines.size >= MOST_LINES) return;
    if ((failures.get(id)?.until ?? 0) > Date.now()) return;
    void offer(id, note.run);
  } else if (signal?.kind === "offer" && !handled.has(signal.sid)) {
    handled.add(signal.sid);
    if (line) drop(line, false);
    if (lines.size < MOST_LINES) void answer(id, note, signal);
  }
}

/** a device as its line describes it, which is newer than any report */
export function freshen<T extends { id: string; ageMs?: number; state?: any }>(
  device: T,
): T {
  const line = lineTo(device.id);
  if (line?.state)
    return { ...device, state: line.state, ageMs: Date.now() - line.heardAt };
  // said goodbye after this report
  const left = leftAt.get(device.id);
  if (left && Date.now() - (device.ageMs ?? 0) <= left + 1_000)
    return { ...device, ageMs: Math.max(device.ageMs ?? 0, 100_000) };
  return device;
}

/** null when there is no line, then it has to go through the server */
export function commandOverLink(
  id: string,
  command: { type: string; payload?: unknown },
): Promise<void> | null {
  const line = lineTo(id);
  const number = ++commands;
  if (!line || !send(line, { t: "command", id: number, command })) return null;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      // it does not answer, so it is not a line any more
      drop(line, false);
    }, ANSWER_MS);
    line.waiting.set(number, (error) => {
      clearTimeout(timeout);
      line.waiting.delete(number);
      if (error) reject(new Error(error));
      else resolve();
    });
  });
}

export function prepareOverLink(id: string, track: object): void {
  const line = lineTo(id);
  if (line) send(line, { t: "prepare", track });
}

export function closeLinks(): void {
  for (const line of [...lines.values()]) {
    send(line, { t: "bye" });
    drop(line, false);
  }
}

/** back from the background, where the system may have stopped everything */
export function wakeLinks(): void {
  for (const line of [...lines.values()])
    if (line.open && Date.now() - line.heardAt > DEAD_MS) drop(line, false);
  failures.clear();
  if ([...lines.values()].some((line) => line.open)) return;
  wake = Date.now();
  host?.tell();
}

export function startLink(next: LinkHost): void {
  if (host || !supported()) return;
  host = next;
  host.watch(pushAll);
  setInterval(() => {
    for (const line of [...lines.values()]) {
      if (!line.open) continue;
      if (Date.now() - line.heardAt > DEAD_MS) drop(line, false);
      else push(line);
    }
  }, BEAT_MS);
  window.addEventListener("pagehide", closeLinks);
  window.addEventListener("online", wakeLinks);
}
