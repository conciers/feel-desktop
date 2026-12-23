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
  /** worked out on this phone, missing until it was seen once */
  online?: boolean;
}

export interface ConnectCommand {
  type: string;
  payload?: Record<string, unknown>;
}
