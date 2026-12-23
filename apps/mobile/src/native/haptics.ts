import { notify } from "./host";

/** a light tick, for taps that change something */
export const tapFeedback = (): void => notify("haptic", { kind: "tick" });
/** a firmer one, for long presses and thrown gestures */
export const pressFeedback = (): void => notify("haptic", { kind: "press" });
