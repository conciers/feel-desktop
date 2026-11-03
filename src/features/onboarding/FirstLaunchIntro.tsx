import { useUiLabel } from "@/languages/UiText";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useOnboarding } from "./onboardingStore";

export function FirstLaunchIntro() {
  const uiLabel = useUiLabel();

  const done = useOnboarding((s) => s.introDone);
  const finish = useOnboarding((s) => s.finishIntro);
  const [phase, setPhase] = useState<"hello" | "account" | "exit">("hello");
  const [computer, setComputer] = useState("");
  useEffect(() => {
    if (done) return;
    let live = true;
    const root = document.getElementById("root");
    const wasInert = root?.inert;
    if (root) root.inert = true;
    void window.feelElectron
      ?.getComputerName?.()
      .then((name) => {
        if (live) setComputer(name.trim().slice(0, 80));
      })
      .catch(() => {});
    const greeting = setTimeout(() => setPhase("account"), 4000);
    const invitation = setTimeout(() => setPhase("exit"), 5800);
    const exit = setTimeout(finish, 6400);
    return () => {
      live = false;
      if (root) root.inert = Boolean(wasInert);
      clearTimeout(greeting);
      clearTimeout(invitation);
      clearTimeout(exit);
    };
  }, [done, finish]);
  if (done) return null;
  return createPortal(
    <motion.div
      className="fixed inset-0 z-[10000] bg-black text-white grid place-items-center"
      initial={{ opacity: 1 }}
      animate={{ opacity: phase === "exit" ? 0 : 1 }}
      transition={{ duration: 0.6 }}
      data-no-window-drag
    >
      <div role="status" aria-live="polite" className="text-center px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={phase === "hello" ? "hello" : "account"}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
          >
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight break-words max-w-3xl">
              {phase === "hello"
                ? `Hello${computer ? `, ${computer}` : ""}.`
                : uiLabel("Let’s make you an account.")}
            </h1>
            {phase === "hello" && (
              <div
                aria-hidden="true"
                className="flex justify-center gap-2.5 mt-7"
              >
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="feel-welcome-dot block h-1.5 w-1.5 rounded-full bg-white/65"
                    style={{ animationDelay: `${i * 160}ms` }}
                  />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>,
    document.body,
  );
}
