/** entries at the end of a device's queue that are not songs, see accountSync.ts */
export const NOTE = "feel-sync:";

export interface Reported {
  id: string;
  /** time since it reported */
  ageMs?: number;
  state?: { queue?: any[] };
}

export function isNote(track: { id?: unknown } | null | undefined): boolean {
  return typeof track?.id === "string" && track.id.startsWith(NOTE);
}

/** what a device really has in its queue */
export function withoutNotes<T extends Reported>(device: T): T {
  if (!device.state?.queue?.some(isNote)) return device;
  const queue = device.state.queue.filter((track) => !isNote(track));
  return { ...device, state: { ...device.state, queue } };
}
