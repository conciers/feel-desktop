import type { WindowStateHookResult } from "@/features/navigation/hooks/useWindowState";

export type { WindowStateHookResult };

const FULL_SCREEN: WindowStateHookResult = {
  isMaximized: true,
  isFullScreen: true,
  isEdgeToEdge: true,
};

export function useWindowState(): WindowStateHookResult {
  return FULL_SCREEN;
}

export default useWindowState;
