import type {
  RepeatMode,
  PlayerStatus,
} from "@/features/player/engine/playerEngine";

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
  /** time since the device last reported, by the server's clock */
  ageMs?: number;
  /** ageMs as a moment on this device's performance.now() clock */
  reportedAt?: number;
  /** worked out here from ageMs */
  online?: boolean;
}

export interface ConnectCommand {
  type: string;
  payload?: Record<string, unknown>;
}
