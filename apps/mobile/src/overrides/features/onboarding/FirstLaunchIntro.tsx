import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useOnboarding } from "@/features/onboarding/onboardingStore";
import { useUiLabel } from "@/languages/UiText";
import { tapFeedback } from "~/native/haptics";
import { Aura } from "~/ui/Aura";
import { EASE } from "~/ui/Sheet";

const LINE_MS = 1500;

/** hello, once: the mark you saw while the app started begins to talk */
export function FirstLaunchIntro() {
  const uiLabel = useUiLabel();
  const done = useOnboarding((state) => state.introDone);
  const finish = useOnboarding((state) => state.finishIntro);
  const [line, setLine] = useState(0);
  const lines = [
    "",
    uiLabel("Hello."),
    uiLabel("Your music, in your pocket."),
    uiLabel("Let’s make you an account."),
  ];
  const last = lines.length - 1;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(
      () => (line >= last ? finish() : setLine(line + 1)),
      line === 0 ? 650 : LINE_MS,
    );
    return () => clearTimeout(timer);
  }, [done, finish, line, last]);

  return createPortal(
    <AnimatePresence>
      {!done && (
        <motion.button
          type="button"
          aria-label={uiLabel("Continue")}
          className="fixed inset-0 z-[10000] border-0 bg-black p-0 text-white"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          onClick={() => {
            tapFeedback();
            if (line >= last) finish();
            else setLine(line + 1);
          }}
        >
          <motion.span
            className="absolute left-1/2 top-1/2 -ml-[44px] -mt-[44px] block"
            animate={{ y: line === 0 ? 0 : -76 }}
            transition={{ duration: 0.8, ease: EASE }}
          >
            <Aura size={88} pulse={line} />
          </motion.span>
          <span
            role="status"
            aria-live="polite"
            className="absolute inset-x-[30px] top-[calc(50%+48px)] block"
          >
            <AnimatePresence mode="wait">
              <motion.span
                key={line}
                initial={{ opacity: 0, y: 18, filter: "blur(12px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -14, filter: "blur(12px)" }}
                transition={{ duration: 0.4, ease: EASE }}
                className="block text-[33px] font-[680] leading-[1.12] tracking-[-0.045em] [text-wrap:balance]"
              >
                {lines[line]}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.button>
      )}
    </AnimatePresence>,
    document.body,
  );
}
