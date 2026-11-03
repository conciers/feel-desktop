import { useUiLabel } from "@/languages/UiText";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LuGlobe, LuUserRound, LuLogOut } from "react-icons/lu";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useModalStore } from "@/features/library/store/modalStore";
export function SidebarProfile({
  horizontal = false,
}: {
  horizontal?: boolean;
}) {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user),
    navigate = useNavigate(),
    reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [contextPosition, setContextPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const logout = useAuthStore((s) => s.logout);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setOpen(false);
    setContextPosition(null);
  }, [user?.id]);
  useEffect(() => {
    if (!open) return;
    const focusFrame = requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus(),
    );
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  if (!user) return null;
  const go = (path: string) => {
    setOpen(false);
    useModalStore.getState().closeSearch();
    navigate(path);
  };
  return (
    <div
      ref={root}
      className={
        "relative flex items-center " + (horizontal ? "flex-row" : "flex-col")
      }
    >
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            role="menu"
            aria-label={uiLabel("Profile shortcuts")}
            onKeyDown={(event) => {
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="menuitem"]',
                ),
              );
              const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              const next =
                event.key === "ArrowDown"
                  ? (index + 1) % buttons.length
                  : event.key === "ArrowUp"
                    ? (index + buttons.length - 1) % buttons.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? buttons.length - 1
                        : undefined;
              if (next !== undefined) {
                event.preventDefault();
                event.stopPropagation();
                buttons[next]?.focus();
              }
            }}
            initial={{
              opacity: 0,
              ...(horizontal
                ? { width: 0, x: 12, marginRight: 0 }
                : { height: 0, y: 16, marginBottom: 0 }),
            }}
            animate={{
              opacity: 1,
              ...(horizontal
                ? { width: "auto", x: 0, marginRight: 16 }
                : { height: "auto", y: 0, marginBottom: 20 }),
            }}
            exit={{
              opacity: 0,
              ...(horizontal
                ? { width: 0, x: 10, marginRight: 0 }
                : { height: 0, y: 12, marginBottom: 0 }),
            }}
            transition={{
              duration: reduced ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={
              "flex items-center overflow-hidden " +
              (horizontal ? "gap-3" : "flex-col gap-4")
            }
          >
            {[
              { label: "Friends & rooms", path: "/social", Icon: LuGlobe },
              { label: "Your profile", path: "/profile", Icon: LuUserRound },
            ].map(({ label, path, Icon }, index) => (
              <motion.button
                key={path}
                type="button"
                role="menuitem"
                aria-label={label}
                title={label}
                initial={reduced ? false : { opacity: 0, y: 12, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.2,
                  delay: reduced ? 0 : (1 - index) * 0.035,
                }}
                whileHover={reduced ? {} : { scale: 1.1 }}
                whileTap={reduced ? {} : { scale: 0.9 }}
                onClick={() => go(path)}
                className="h-8 w-8 shrink-0 grid place-items-center p-0 rounded-full bg-transparent border-0 text-text-primary cursor-pointer hover:bg-white/10"
              >
                <Icon size={23} />
                <span className="sr-only">{label}</span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        ref={trigger}
        type="button"
        data-tour="profile"
        aria-label={uiLabel("Open profile menu")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setContextPosition(null);
          setOpen((v) => !v);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setContextPosition({ x: event.clientX, y: event.clientY });
        }}
        whileHover={reduced ? {} : { scale: 1.05 }}
        whileTap={reduced ? {} : { scale: 0.92 }}
        className="relative p-0 rounded-full border-0 bg-transparent cursor-pointer shrink-0"
      >
        <UserAvatar user={user} size={32} />
        <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-bg-primary" />
      </motion.button>
      <DropdownMenu
        trigger={<span />}
        open={contextPosition !== null}
        onOpenChange={(next) => {
          if (!next) setContextPosition(null);
        }}
        position={contextPosition}
        items={[
          {
            id: "logout",
            label: "Log Out",
            icon: <LuLogOut size={16} />,
            disabled: loggingOut,
            onClick: async () => {
              if (loggingOut) return;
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
