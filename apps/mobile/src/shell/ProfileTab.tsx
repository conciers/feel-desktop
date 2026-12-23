import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LuGlobe, LuLogOut, LuUserRound } from "react-icons/lu";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useModalStore } from "@/features/library";
import { useUiLabel } from "@/languages/UiText";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { useBack } from "~/app/backStack";
import { tapFeedback } from "~/native/haptics";

const SHORTCUTS = [
  { label: "Friends & rooms", path: "/social", Icon: LuGlobe },
  { label: "Your profile", path: "/profile", Icon: LuUserRound },
];

/** tap fans the shortcuts out above the dock, holding offers to log out */
export function ProfileTab({ active }: { active: boolean }) {
  const uiLabel = useUiLabel();
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useBack(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  if (!user) return null;

  return (
    <div ref={root} className="relative flex flex-1 justify-center">
      <AnimatePresence>
        {open && (
          <div
            role="menu"
            aria-label={uiLabel("Profile shortcuts")}
            className="absolute bottom-[calc(100%+var(--fan-lift,16px))] right-[4px] z-10 flex flex-col items-end gap-[10px]"
          >
            {SHORTCUTS.map(({ label, path, Icon }, index) => (
              <motion.button
                key={path}
                type="button"
                role="menuitem"
                onClick={() => {
                  tapFeedback();
                  setOpen(false);
                  useModalStore.getState().closeSearch();
                  navigate(path);
                }}
                initial={
                  reduced
                    ? { opacity: 0 }
                    : { opacity: 0, y: 34 + 26 * (1 - index), scale: 0.5 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: reduced ? 0 : 26,
                  scale: reduced ? 1 : 0.7,
                  transition: { duration: 0.14 },
                }}
                transition={{
                  type: "spring",
                  stiffness: 380,
                  damping: 24,
                  delay: reduced ? 0 : (1 - index) * 0.045,
                }}
                whileTap={{ scale: 0.95 }}
                style={{ transformOrigin: "100% 100%" }}
                className="feel-dock flex h-[50px] items-center gap-[12px] rounded-full border-0 pl-[20px] pr-[17px] text-[15px] font-[550] text-text-primary"
              >
                <span className="whitespace-nowrap">{uiLabel(label)}</span>
                <Icon size={21} />
              </motion.button>
            ))}
          </div>
        )}
      </AnimatePresence>
      <button
        type="button"
        data-tour="profile"
        aria-label={uiLabel("Open profile menu")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          tapFeedback();
          setOpen((value) => !value);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setOpen(false);
          setMenuOpen(true);
        }}
        className="flex h-full w-full items-center justify-center border-0 bg-transparent p-0"
      >
        <motion.span
          animate={{ scale: open ? 0.86 : 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          className={`relative rounded-full ring-2 transition-shadow duration-300 ${
            active || open ? "ring-text-primary" : "ring-transparent"
          }`}
        >
          <UserAvatar user={user} size={30} />
          <span className="absolute -bottom-[1px] -right-[1px] h-[9px] w-[9px] rounded-full bg-emerald-400 ring-2 ring-bg-primary" />
        </motion.span>
      </button>
      <DropdownMenu
        trigger={<span />}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        items={[
          {
            id: "logout",
            label: uiLabel("Log Out"),
            icon: <LuLogOut size={18} />,
            danger: true,
            disabled: loggingOut,
            onClick: async () => {
              setLoggingOut(true);
              try {
                await logout();
                navigate("/login", { replace: true });
              } finally {
                setLoggingOut(false);
              }
            },
          },
        ]}
      />
    </div>
  );
}
