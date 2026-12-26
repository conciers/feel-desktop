import { shown } from "../engine/elsewhere";
import { usePlayerStore } from "./playerStore";

/** the player on screen: this computer's, or that of the device it controls */
export const useShownStore = shown(usePlayerStore);
