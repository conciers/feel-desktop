import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getAuthSession } from "@/shared/api/auth-session";

function hasUsedFeel() {
  try {
    return Boolean(
      getAuthSession() ||
      localStorage.getItem("feel_personalization_v1") ||
      localStorage.getItem("feel_listening_statistics_v1"),
    );
  } catch {
    return false;
  }
}

export const useOnboarding = create<{
  introDone: boolean;
  awaitingAccount: boolean;
  completed: Record<string, boolean>;
  steps: Record<string, number>;
  finishIntro: () => void;
  startTour: () => void;
  setStep: (owner: string, step: number) => void;
  finishTour: (owner: string) => void;
}>()(
  persist(
    (set) => ({
      introDone: hasUsedFeel(),
      awaitingAccount: false,
      completed: {},
      steps: {},
      finishIntro: () => set({ introDone: true, awaitingAccount: true }),
      startTour: () => set({ awaitingAccount: true }),
      setStep: (owner, step) =>
        set((s) => ({
          steps: { ...s.steps, [owner]: Math.max(0, Math.min(6, step)) },
        })),
      finishTour: (owner) =>
        set((s) => ({
          awaitingAccount: false,
          completed: { ...s.completed, [owner]: true },
        })),
    }),
    { name: "feel_onboarding_v1", version: 1 },
  ),
);
