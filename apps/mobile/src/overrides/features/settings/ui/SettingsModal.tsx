import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LuChevronLeft, LuChevronRight, LuLogOut, LuX } from "react-icons/lu";
import { Search2Line } from "@mingcute/react";
import { useAuthStore } from "@/features/auth";
import { useModalStore } from "@/features/library";
import {
  SettingsTabContent,
  TAB_GROUPS,
  TAB_ICONS,
  useSettingsTabs,
  type TabId,
} from "@/features/settings/ui/settingsTabs";
import { useTranslation } from "@/languages";
import { useUiLabel } from "@/languages/UiText";
import { UserAvatar } from "@/shared/ui";
import { ProfileName } from "@/shared/ui/ProfileName";
import { useBack } from "~/app/backStack";
import { tapFeedback } from "~/native/haptics";
import { EASE, Sheet } from "~/ui/Sheet";

// every section keeps its own light, the only colour in an otherwise plain list
const GLOW: Record<TabId, string> = {
  Profile: "#ff7ab8",
  "Sign-in": "#ffb35c",
  Devices: "#5cd6ff",
  Statistics: "#7dffb0",
  Appearance: "#b18cff",
  Custom: "#ff8c6b",
  Overlay: "#6ba8ff",
  Playback: "#5cffd1",
  Shortcuts: "#c5cbd8",
  Youtube: "#ff5f5f",
  Discord: "#8d99ff",
  Storage: "#ffd75c",
  About: "#9fb4c8",
};

const PAGE = { duration: 0.34, ease: EASE } as const;

function Row({
  id,
  label,
  hint,
  onOpen,
}: {
  id: TabId;
  label: string;
  hint?: string;
  onOpen: () => void;
}) {
  const Icon = TAB_ICONS[id];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-[56px] w-full items-center gap-[14px] border-0 bg-transparent px-[14px] py-[9px] text-left transition-colors active:bg-text-primary/[0.07]"
    >
      <span
        className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[11px] text-text-primary"
        style={{
          background: `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${GLOW[id]} 62%, transparent), color-mix(in srgb, ${GLOW[id]} 16%, transparent))`,
        }}
      >
        <Icon size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="truncate text-[15.5px] font-[550] text-text-primary">
          {label}
        </span>
        {hint && (
          <span className="truncate text-[12.5px] text-text-tertiary">
            {hint}
          </span>
        )}
      </span>
      <LuChevronRight size={18} className="shrink-0 text-text-tertiary" />
    </button>
  );
}

export default function SettingsModal() {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const open = useModalStore((state) => state.settingsOpen);
  const close = useModalStore((state) => state.closeSettings);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [page, setPage] = useState<TabId | null>(null);
  const [query, setQuery] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const { tabLabels, tabDescriptions, matchingTabIds, filteredGroups } =
    useSettingsTabs(query);

  useEffect(() => {
    const profile = () => {
      setPage("Profile");
      useModalStore.setState({ settingsOpen: true });
    };
    window.addEventListener("feel:edit-profile", profile);
    return () => window.removeEventListener("feel:edit-profile", profile);
  }, []);

  // starts over once the sheet has slid away
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => {
      setPage(null);
      setQuery("");
    }, 400);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <Sheet open={open} onClose={close} tall label={uiLabel("Settings")}>
      <SettingsPages
        page={page}
        onBack={() => setPage(null)}
        list={
          <div className="flex flex-col gap-[22px] px-[16px] pb-[26px]">
            <header className="flex items-center justify-between pl-[4px]">
              <h2 className="m-0 text-[30px] font-[650] tracking-[-0.035em] text-text-primary">
                {uiLabel("Settings")}
              </h2>
              <CloseButton onClick={close} />
            </header>

            {user && !query && (
              <button
                type="button"
                onClick={() => {
                  tapFeedback();
                  setPage("Profile");
                }}
                className="feel-lens relative flex items-center gap-[14px] overflow-hidden rounded-[24px] border-0 p-[16px] text-left transition-transform active:scale-[0.98]"
              >
                <span aria-hidden="true" className="feel-settings-prism" />
                <UserAvatar user={user} size={58} />
                <span className="relative flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="truncate text-[19px] font-[650] tracking-[-0.02em] text-text-primary">
                    <ProfileName user={user} />
                  </span>
                  <span className="truncate text-[13.5px] text-text-secondary">
                    {user.username ? `@${user.username}` : user.email}
                  </span>
                </span>
                <LuChevronRight
                  size={20}
                  className="relative text-text-secondary"
                />
              </button>
            )}

            <label className="feel-field flex h-[46px] items-center gap-[10px] rounded-[15px] px-[14px]">
              <Search2Line size={18} className="shrink-0 text-text-tertiary" />
              <input
                type="search"
                enterKeyHint="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("settings.search_placeholder")}
                placeholder={uiLabel("Find a setting…")}
                className="min-w-0 flex-1 border-0 bg-transparent text-text-primary outline-none placeholder:text-text-tertiary"
              />
            </label>

            {filteredGroups.map((group) => (
              <section key={group.labelKey} className="flex flex-col gap-[8px]">
                <h3 className="m-0 pl-[6px] text-[13px] font-[550] text-text-tertiary">
                  {uiLabel(
                    group.labelKey === "application"
                      ? "System"
                      : group.labelKey[0].toUpperCase() +
                          group.labelKey.slice(1),
                  )}
                </h3>
                <div className="feel-lens overflow-hidden rounded-[20px]">
                  {group.ids.map((id) => (
                    <Row
                      key={id}
                      id={id}
                      label={tabLabels[id]}
                      hint={query ? tabDescriptions[id] : undefined}
                      onOpen={() => {
                        tapFeedback();
                        setPage(id);
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
            {matchingTabIds?.size === 0 && (
              <p className="m-0 py-[28px] text-center text-[14px] text-text-tertiary">
                {t("search.no_results")}
              </p>
            )}

            {user && !query && (
              <button
                type="button"
                disabled={loggingOut}
                onClick={async () => {
                  setLoggingOut(true);
                  try {
                    await logout();
                    close();
                    navigate("/login", { replace: true });
                  } finally {
                    setLoggingOut(false);
                  }
                }}
                className="feel-lens flex h-[54px] items-center justify-center gap-[10px] rounded-[20px] border-0 text-[15px] font-[550] text-red-400 transition-transform active:scale-[0.98] disabled:opacity-50"
              >
                <LuLogOut size={18} />
                {uiLabel("Log Out")}
              </button>
            )}
          </div>
        }
        detail={(id) => (
          <>
            <header className="sticky top-0 z-10 flex h-[50px] shrink-0 items-center gap-[6px] px-[10px]">
              <button
                type="button"
                aria-label={t("common.back")}
                onClick={() => setPage(null)}
                className="grid h-[40px] w-[40px] place-items-center rounded-full border-0 bg-transparent text-text-primary transition-transform active:scale-90"
              >
                <LuChevronLeft size={25} />
              </button>
              <h2 className="m-0 min-w-0 flex-1 truncate text-[20px] font-[650] tracking-[-0.025em] text-text-primary">
                {tabLabels[id]}
              </h2>
              <CloseButton onClick={close} />
            </header>
            <Siblings
              page={id}
              labels={tabLabels}
              onOpen={(next) => {
                tapFeedback();
                setPage(next);
              }}
            />
            <div className="feel-settings-page min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-[16px] pb-[calc(var(--safe-bottom)+24px)] pt-[6px]">
              <motion.div
                key={id}
                initial={{ opacity: 0, y: reduced ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={PAGE}
              >
                <SettingsTabContent tab={id} searchQuery={query} />
              </motion.div>
            </div>
          </>
        )}
      />
    </Sheet>
  );
}

/** the list stays mounted behind the page, so going back lands where you left it */
function SettingsPages({
  page,
  onBack,
  list,
  detail,
}: {
  page: TabId | null;
  onBack: () => void;
  list: React.ReactNode;
  detail: (page: TabId) => React.ReactNode;
}) {
  const reduced = useReducedMotion();
  // mounted after the sheet's own handler, so back leaves the page first
  useBack(page !== null, onBack);
  return (
    <div className="absolute inset-0 top-[24px] overflow-hidden">
      <motion.div
        inert={page !== null}
        animate={
          reduced
            ? { opacity: page ? 0 : 1 }
            : { x: page ? "-26%" : 0, opacity: page ? 0 : 1 }
        }
        initial={false}
        transition={PAGE}
        className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain pb-(--safe-bottom)"
      >
        {list}
      </motion.div>
      <AnimatePresence>
        {page && (
          <motion.div
            key="page"
            initial={reduced ? { opacity: 0 } : { x: "100%", opacity: 0.4 }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { x: "100%", opacity: 0 }}
            transition={PAGE}
            className="absolute inset-0 flex flex-col"
          >
            {detail(page)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** neighbours of the open page, the desktop's second tab row */
function Siblings({
  page,
  labels,
  onOpen,
}: {
  page: TabId;
  labels: Record<TabId, string>;
  onOpen: (id: TabId) => void;
}) {
  const ids = TAB_GROUPS.find((group) => group.ids.includes(page))?.ids ?? [];
  if (ids.length < 2) return null;
  return (
    <div
      role="tablist"
      className="flex shrink-0 gap-[4px] overflow-x-auto px-[16px] pb-[12px] pt-[4px] [scrollbar-width:none]"
    >
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === page}
          onClick={() => onOpen(id)}
          className={`relative isolate h-[36px] shrink-0 rounded-full border-0 bg-transparent px-[15px] text-[13.5px] font-[550] transition-colors ${
            id === page ? "text-bg-primary" : "text-text-secondary"
          }`}
        >
          {id === page && (
            <motion.span
              layoutId="phone-settings-pill"
              className="absolute inset-0 -z-10 rounded-full bg-text-primary"
              transition={{ type: "spring", stiffness: 480, damping: 38 }}
            />
          )}
          {labels[id]}
        </button>
      ))}
    </div>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t("common.close")}
      onClick={onClick}
      className="feel-lens grid h-[36px] w-[36px] shrink-0 place-items-center rounded-full border-0 text-text-secondary transition-transform active:scale-90"
    >
      <LuX size={18} />
    </button>
  );
}
