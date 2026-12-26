import { toClientTrack } from "@/shared/api/track";
import type { Track } from "@/shared/types";
import type { RemoteState } from "./types";

/** what this device shows for the other one, in the player's own vocabulary */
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

/** the first command can wait for a device that checks in slowly, past this its word wins again */
const PATCH_LIFETIME_MS = 10_000;

const SEEK_TOLERANCE_MS = 2_500;
/** two reports further apart than this mean somebody moved the song */
const JUMP_MS = 1_500;
const STEADY_REPORTS = 6;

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
  // "loading" is only ours to show, the other device goes straight on to playing
  if (key === "status" && value === "loading")
    return server.status === "playing" || server.status === "loading";
  if (typeof value === "number")
    return Math.abs(value - (server[key] as number)) < 0.02;
  return Object.is(value, server[key]);
};

/**
 * Commands take a sync round trip to show up in the device's own state. Until
 * then its last answer is stale, and showing it would make every tap flicker
 * back. Each tapped value is held until the device agrees or time runs out.
 */
export class OptimisticRemote {
  private server: RemoteSnapshot | null = null;
  /** when the song would have started, from the last few reports */
  private starts: number[] = [];
  private pending: PendingPatch[] = [];

  reset(): void {
    this.server = null;
    this.starts = [];
    this.pending = [];
  }

  receive(state: RemoteState, now: number, reportedAt = now): RemoteSnapshot {
    const server = parseRemoteState(state, reportedAt);
    this.server = this.steady(server);
    this.pending = this.pending.filter(
      (patch) =>
        now - patch.at < PATCH_LIFETIME_MS &&
        !agrees(patch.key, patch.value, this.server!, now, patch.at),
    );
    return this.view(now)!;
  }

  /**
   * A report is never ahead of the music, only behind: a device reads its
   * position a moment before the server puts the time on it. Of the last few,
   * the one that is furthest along is the closest to what you hear there.
   */
  private steady(server: RemoteSnapshot): RemoteSnapshot {
    const last = this.server;
    const same =
      last?.track?.id === server.track?.id && last?.status === server.status;
    // a song that did not move was sent from the same stored state, keep
    // counting from the first sight of it
    if (last && same && last.positionMs === server.positionMs)
      return { ...server, at: Math.min(last.at, server.at) };
    const played = server.positionMs / server.playbackRate;
    const start = server.at - played;
    const goesOn =
      last !== null &&
      same &&
      server.status === "playing" &&
      last.playbackRate === server.playbackRate &&
      Math.abs(last.at - last.positionMs / last.playbackRate - start) < JUMP_MS;
    this.starts = goesOn
      ? [...this.starts, start].slice(-STEADY_REPORTS)
      : [start];
    return { ...server, at: Math.min(...this.starts) + played };
  }

  apply(patch: RemotePatch, now: number): RemoteSnapshot | null {
    const keys = Object.keys(patch) as Array<keyof RemotePatch>;
    this.pending = this.pending.filter((entry) => !keys.includes(entry.key));
    for (const key of keys)
      this.pending.push({ key, value: patch[key], at: now });
    return this.view(now);
  }

  /** the command never arrived, drop what it promised */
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
