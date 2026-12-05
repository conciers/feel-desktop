import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useOnboarding } from "./onboardingStore";

export const TOUR_STEPS = [
  {
    title: "Home",
    anchor: "home",
    route: "/",
    text: "Perfect, you’re now logged in! Listen to more music to unlock more features in Home.",
  },
  {
    title: "Search",
    anchor: "search",
    route: "/",
    text: "Want to find a specific song? Tap the Search button and type the song’s name to find it.",
  },
  {
    title: "Library",
    anchor: "library",
    route: "/library",
    text: "Find the songs you’ve liked in Liked songs, alongside your playlists and imported playlists.",
  },
  {
    title: "Playlists",
    anchor: "playlists",
    route: "/library",
    text: "Create a playlist, or paste a playlist link to import from Spotify, YouTube, Apple Music, SoundCloud, or Deezer.",
  },
  {
    title: "Settings",
    anchor: "settings",
    route: "/library",
    text: "Here you can customize your Feel experience to make it your own.",
  },
  {
    title: "Profile",
    anchor: "profile",
    route: "/profile",
    text: "Want to customize your avatar? Open Settings, or choose Edit profile on your profile page.",
  },
  {
    title: "You’re all set",
    anchor: "",
    route: "/",
    text: "That’s it! You know your way around Feel now. Have fun, and enjoy the music.",
  },
] as const;

export function WelcomeTour() {
  const owner = useAuthStore((s) =>
    s.status === "authenticated" ? s.user?.id : undefined,
  );
  const state = useOnboarding();
  const active = Boolean(
    owner &&
    state.introDone &&
    state.awaitingAccount &&
    !state.completed[owner],
  );
  if (!active || !owner) return null;
  return <Tour owner={owner} step={Math.min(6, state.steps[owner] || 0)} />;
}

function Tour({ owner, step }: { owner: string; step: number }) {
  const uiLabel = useUiLabel();

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setStep = useOnboarding((s) => s.setStep);
  const finish = useOnboarding((s) => s.finishTour);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [bounds, setBounds] = useState<DOMRect | null>(null);
  const [position, setPosition] = useState({ left: 24, top: 80 });
  const current = TOUR_STEPS[step];
  useEffect(() => {
    if (pathname !== current.route) navigate(current.route, { replace: true });
  }, [current.route, pathname, navigate]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = document.getElementById("root");
    const wasInert = root?.inert;
    if (root) root.inert = true;
    next.current?.focus({ preventScroll: true });
    return () => {
      if (root) root.inert = Boolean(wasInert);
      previous?.focus?.();
    };
  }, []);
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      const target = current.anchor
        ? document.querySelector<HTMLElement>(`[data-tour="${current.anchor}"]`)
        : null;
      const rect = target?.getBoundingClientRect();
      const usable = rect && rect.width > 0 && rect.height > 0 ? rect : null;
      // Keep the spotlight in place while a new route mounts its target.
      if (current.anchor && !usable && card.current?.dataset.positioned) return;
      setBounds(usable);
      if (card.current) card.current.dataset.positioned = "true";
      const width = Math.min(360, window.innerWidth - 32),
        height = card.current?.offsetHeight || 270;
      let left = (window.innerWidth - width) / 2,
        top = (window.innerHeight - height) / 2;
      if (usable) {
        if (usable.right + width + 24 < window.innerWidth) {
          left = usable.right + 20;
          top = usable.top - 24;
        } else if (usable.left - width - 24 > 0) {
          left = usable.left - width - 20;
          top = usable.top - 24;
        } else {
          left = usable.left + usable.width / 2 - width / 2;
          top = usable.bottom + 22;
          if (top + height > window.innerHeight - 16)
            top = usable.top - height - 22;
        }
      }
      setPosition({
        left: Math.max(16, Math.min(window.innerWidth - width - 16, left)),
        top: Math.max(16, Math.min(window.innerHeight - height - 16, top)),
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    if (card.current) observer.observe(card.current);
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.getElementById("root") || document.body, {
      childList: true,
      subtree: true,
    });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    next.current?.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [current.anchor, step]);
  return createPortal(
    <div className="fixed inset-0 z-[10001] text-white" data-no-window-drag>
      {bounds ? (
        <div
          className="absolute rounded-xl border border-white/65 pointer-events-none transition-all duration-200"
          style={{
            left: bounds.left - 8,
            top: bounds.top - 8,
            width: bounds.width + 16,
            height: bounds.height + 16,
            boxShadow: "0 0 0 9999px rgba(0,0,0,.78)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/80" />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feel-tour-title"
        aria-describedby="feel-tour-description"
        className="absolute w-[360px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-32px)] overflow-y-auto rounded-[20px] bg-[#080808] border border-white/[.09] p-6 shadow-2xl transition-[left,top] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={position}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            finish(owner);
          }
          if (event.key === "Tab") {
            const buttons = Array.from(
              card.current?.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)",
              ) || [],
            );
            const index = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            );
            if (event.shiftKey && index <= 0) {
              event.preventDefault();
              buttons.at(-1)?.focus();
            } else if (
              !event.shiftKey &&
              (index === buttons.length - 1 || index < 0)
            ) {
              event.preventDefault();
              buttons[0]?.focus();
            }
          }
        }}
      >
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
        >
          <p className="text-[10px] font-bold tracking-wider text-white/60 mb-2">
            <UiText id="c5964dcff2fd" />
            {step + 1}
            <UiText id="208104f699ae" />
          </p>
          <h2
            id="feel-tour-title"
            aria-live="polite"
            className="text-lg font-semibold tracking-tight mb-2"
          >
            {uiLabel(current.title)}
          </h2>
          <p
            id="feel-tour-description"
            className="text-[13px] text-white/60 leading-relaxed min-h-[84px]"
          >
            {uiLabel(current.text)}
          </p>
        </motion.div>
        <div className="flex gap-1.5 mt-4 mb-5" aria-hidden="true">
          {TOUR_STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? "w-4 bg-white/85" : "w-1.5 bg-white/20"}`}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => finish(owner)}
            className="text-xs text-white/45 hover:text-white px-1 py-2 mr-auto"
          >
            <UiText id="3da474537ac3" />
          </button>
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(owner, step - 1)}
            className="rounded-full bg-white/[.055] hover:bg-white/10 disabled:opacity-30 px-4 py-2 text-xs font-medium"
          >
            <UiText id="b52b36b7269f" />
          </button>
          <button
            ref={next}
            type="button"
            onClick={() =>
              step === 6 ? finish(owner) : setStep(owner, step + 1)
            }
            className="rounded-full bg-white text-black hover:bg-white/90 px-5 py-2 text-xs font-semibold"
          >
            {step === 6 ? uiLabel("Let’s go") : uiLabel("Next")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
