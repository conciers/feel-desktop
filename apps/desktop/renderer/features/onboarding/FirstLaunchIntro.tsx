import { useUiLabel } from "@/languages/UiText";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FeelMark, MARK_LIFT, MARK_SIZE } from "@/features/auth/ui/FeelMark";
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
      className="fixed inset-0 z-[10000] bg-black text-white"
      initial={{ opacity: 1 }}
      animate={{ opacity: phase === "exit" ? 0 : 1 }}
      transition={{ duration: 0.6 }}
      data-no-window-drag
    >
      {/* the login page shows its own mark at the same place and takes it from here */}
      <div
        className="absolute left-1/2 top-1/2"
        style={{ translate: `-50% calc(-50% - ${MARK_LIFT}px)` }}
      >
        <FeelMark size={MARK_SIZE} pulse={phase} />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="absolute inset-x-0 text-center px-8"
        style={{ top: "calc(50% + 24px)" }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={phase === "hello" ? "hello" : "account"}
            initial={{ opacity: 0, y: 18, filter: "blur(12px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -14, filter: "blur(12px)" }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="mx-auto text-3xl sm:text-5xl font-semibold tracking-tight break-words max-w-3xl">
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
