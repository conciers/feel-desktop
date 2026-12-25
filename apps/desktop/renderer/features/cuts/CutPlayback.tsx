import { useEffect } from "react";
import { startCuts } from "./startCuts";

/** leaves the cut parts out, whether the player is open or not */
export function CutPlayback() {
  useEffect(startCuts, []);
  return null;
}
