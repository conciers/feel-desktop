/**
 * The music goes on where it was until it plays on the other device, so nobody
 * hears a gap while that one is still loading.
 */
const PATIENCE_MS = 8_000;
/** two devices are never at the same place, below this nobody notices */
const NOTICEABLE_MS = 450;

/** waits for something other than "loading", null after a while or on `cancelled` */
export function whenLoaded(
  status: () => string | null | undefined,
  subscribe: (listener: () => void) => () => void,
): Promise<string | null> {
  return new Promise((resolve) => {
    let stop = () => {};
    const finish = (result: string | null) => {
      clearTimeout(timeout);
      stop();
      resolve(result);
    };
    const timeout = setTimeout(() => finish(null), PATIENCE_MS);
    const check = () => {
      const now = status();
      if (now !== "loading") finish(now ?? null);
    };
    stop = subscribe(check);
    check();
  });
}

export const isOff = (one: number, other: number): boolean =>
  Math.abs(one - other) > NOTICEABLE_MS;
