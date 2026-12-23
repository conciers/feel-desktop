import type { RepeatMode, PlayerStatus } from "@/features/player";

export interface RemoteState {
  status?: PlayerStatus;
  /** wire format, see toClientTrack */
  track?: any;
  queue?: any[];
  positionMs?: number;
  durationMs?: number;
  volume?: number;
  rate?: number;
  pitch?: number;
  repeat?: RepeatMode;
  shuffle?: boolean;
}

export interface ConnectDevice {
  id: string;
  name: string;
  platform: string;
  state: RemoteState;
  updatedAt: number;
  /** time since the computer last reported, by the server's clock */
  ageMs?: number;
  /** ageMs as a moment on this phone's performance.now() clock */
  reportedAt?: number;
  /** worked out on this phone from ageMs */
  online?: boolean;
}

export interface ConnectCommand {
  type: string;
  payload?: Record<string, unknown>;
}
