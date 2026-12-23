import { toClientTrack } from "@/shared/api/track";
import type { Track } from "@/shared/types";
import type { RemoteState } from "./types";

/** what the phone shows for the computer, in the player's own vocabulary */
export interface RemoteSnapshot {
  status: NonNullable<RemoteState["status"]>;
  track: Track | null;
  queue: Track[];
  currentIndex: number;
  positionMs: number;
  durationMs: number;
  volume: number;
  playbackRate: number;
  pitchSemitones: number;
  repeat: NonNullable<RemoteState["repeat"]>;
  shuffle: boolean;
  /** performance.now() of the moment positionMs was true */
  at: number;
}

export type RemotePatch = Partial<Omit<RemoteSnapshot, "at">>;

/** the first command can wait for a computer that checks in slowly, past this its word wins again */
const PATCH_LIFETIME_MS = 10_000;

const SEEK_TOLERANCE_MS = 2_500;

export function parseRemoteState(
  state: RemoteState,
  now: number,
): RemoteSnapshot {
  const track = state.track ? toClientTrack(state.track) : null;
  const queue = (state.queue ?? []).map((item) => toClientTrack(item));
  return {
    status: track ? (state.status ?? "idle") : "idle",
    track,
    queue,
    currentIndex: track ? queue.findIndex((item) => item.id === track.id) : -1,
    positionMs: state.positionMs ?? 0,
    durationMs: state.durationMs || track?.durationMs || 0,
    volume: state.volume ?? 1,
    playbackRate: state.rate ?? 1,
    pitchSemitones: state.pitch ?? 0,
    repeat: state.repeat ?? "off",
    shuffle: state.shuffle ?? false,
    at: now,
  };
}

/** the song keeps moving between two answers from the server */
export function positionAt(snapshot: RemoteSnapshot, now: number): number {
  if (snapshot.status !== "playing") return snapshot.positionMs;
  const moved = Math.max(0, now - snapshot.at) * snapshot.playbackRate;
  const position = snapshot.positionMs + moved;
  return snapshot.durationMs > 0
    ? Math.min(snapshot.durationMs, position)
    : position;
}

interface PendingPatch {
  key: keyof RemotePatch;
  value: unknown;
  at: number;
}

const agrees = (
  key: keyof RemotePatch,
  value: any,
  server: RemoteSnapshot,
  now: number,
  at: number,
): boolean => {
  if (key === "track") return value?.id === server.track?.id;
  if (key === "queue")
    return (
      value.length === server.queue.length &&
      value.every(
        (track: Track, index: number) => track.id === server.queue[index]?.id,
      )
    );
  if (key === "positionMs")
    return (
      Math.abs(positionAt(server, now) - (value + (now - at))) <
      SEEK_TOLERANCE_MS
    );
  if (typeof value === "number")
    return Math.abs(value - (server[key] as number)) < 0.02;
  return Object.is(value, server[key]);
};

/**
 * Commands take a sync round trip to show up in the computer's own state. Until
 * then its last answer is stale, and showing it would make every tap flicker
 * back. Each tapped value is held until the computer agrees or time runs out.
 */
export class OptimisticRemote {
  private server: RemoteSnapshot | null = null;
  private pending: PendingPatch[] = [];

  reset(): void {
    this.server = null;
    this.pending = [];
  }

  receive(state: RemoteState, now: number, reportedAt = now): RemoteSnapshot {
    const server = parseRemoteState(state, reportedAt);
    // a song that did not move between two answers was sent from the same stored
    // state, keep counting from the first sight of it
    const last = this.server;
    this.server =
      last &&
      last.track?.id === server.track?.id &&
      last.status === server.status &&
      last.positionMs === server.positionMs
        ? { ...server, at: last.at }
        : server;
    this.pending = this.pending.filter(
      (patch) =>
        now - patch.at < PATCH_LIFETIME_MS &&
        !agrees(patch.key, patch.value, this.server!, now, patch.at),
    );
    return this.view(now)!;
  }

  apply(patch: RemotePatch, now: number): RemoteSnapshot | null {
    const keys = Object.keys(patch) as Array<keyof RemotePatch>;
    this.pending = this.pending.filter((entry) => !keys.includes(entry.key));
    for (const key of keys)
      this.pending.push({ key, value: patch[key], at: now });
    return this.view(now);
  }

  /** the command never reached the computer, drop what it promised */
  revert(): void {
    this.pending = [];
  }

  view(now: number): RemoteSnapshot | null {
    if (!this.server) return null;
    const view = {
      ...this.server,
      positionMs: positionAt(this.server, now),
      at: now,
    };
    let positionPatch: PendingPatch | undefined;
    for (const patch of this.pending) {
      if (patch.key === "positionMs") positionPatch = patch;
      else Object.assign(view, { [patch.key]: patch.value });
    }
    if (positionPatch)
      view.positionMs = positionAt(
        {
          ...view,
          positionMs: positionPatch.value as number,
          at: positionPatch.at,
        },
        now,
      );
    if (view.track && view.durationMs === 0)
      view.durationMs = view.track.durationMs || 0;
    view.currentIndex = view.track
      ? view.queue.findIndex((item) => item.id === view.track!.id)
      : -1;
    return view;
  }
}
