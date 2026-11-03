import { create } from "zustand";
export const useRpcArtworkStatus = create<{
  status: "idle" | "converting" | "ready" | "error";
  url: string;
  animated: boolean;
  error: string;
}>(() => ({ status: "idle", url: "", animated: false, error: "" }));
