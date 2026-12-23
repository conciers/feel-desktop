import { useUiLabel } from "@/languages/UiText";
import { ProfileName } from "@/shared/ui/ProfileName";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  CloseLine,
  Search2Line,
  CloseCircleFill,
  ExitLine,
  Link2Line,
} from "@mingcute/react";
import Dialog from "@/shared/ui/Dialog";
import { UserAvatar } from "@/shared/ui";
import { useScrollFade } from "@/shared/hooks";
import { useTranslation } from "@/languages";
import { useModalStore } from "@/features/library";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { useAuthStore } from "@/features/auth";
import { userDisplayName } from "@/entities/user";
import {
  SettingsTabContent,
  TAB_GROUPS,
  TAB_ICONS,
  useSettingsTabs,
  type TabId,
} from "./settingsTabs";

const navGroupClass =
  "flex flex-col gap-[1px] rounded-[14px] bg-bg-surface/70 p-[4px] dark:bg-white/[0.06]";

const font = { fontFamily: "var(--font-inter), sans-serif" } as const;

export default function SettingsModal() {
  const uiLabel = useUiLabel();

  const { t } = useTranslation();
  const open = useModalStore((state) => state.settingsOpen);
  const close = useModalStore((state) => state.closeSettings);

  const [activeTab, setActiveTab] = useState<TabId>("Playback");
  useEffect(() => {
    const profile = () => {
      setActiveTab("Profile");
      useModalStore.setState({ settingsOpen: true });
    };
    window.addEventListener("feel:edit-profile", profile);
    return () => window.removeEventListener("feel:edit-profile", profile);
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const {
    attach: attachNavFade,
    onScroll: onNavScroll,
    style: navFadeStyle,
  } = useScrollFade<HTMLElement>();
  const searchCentered = !searchQuery && !searchFocused;

  const handleClose = () => {
    setSearchQuery("");
    close();
  };

  const { tabLabels, matchingTabIds, filteredGroups } =
    useSettingsTabs(searchQuery);

  useEffect(() => {
    if (!searchQuery.trim()) return;
    if (
      matchingTabIds &&
      matchingTabIds.size > 0 &&
      !matchingTabIds.has(activeTab)
    ) {
      const firstMatch = TAB_GROUPS.flatMap((g) => g.ids).find((id) =>
        matchingTabIds.has(id),
      );
      if (firstMatch) {
        setActiveTab(firstMatch);
      }
    }
  }, [searchQuery, matchingTabIds, activeTab]);

  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const displayName = userDisplayName(user) ?? "Feel";
  const handle = user?.username
    ? `@${user.username}`
    : (user?.email ?? t("settings.manage_account"));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (!next ? handleClose() : undefined)}
      maxWidth={1000}
      className={`p-0 h-[760px] !max-h-[90vh] !flex-col overflow-hidden ${SETTINGS_GLASS_SURFACE}`}
    >
      <div className="shrink-0 px-6 pt-5 pb-3 border-b border-white/5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <div
            className="col-start-2 row-start-1 min-w-0 flex gap-6 max-w-[calc(100vw-280px)] overflow-x-auto"
            role="tablist"
            aria-label={uiLabel("Settings categories")}
          >
            {filteredGroups.map((group) => {
              const selected = group.ids.includes(activeTab);
              return (
                <button
                  key={group.labelKey}
                  role="tab"
                  aria-selected={selected}
                  type="button"
                  onClick={() => setActiveTab(group.ids[0])}
                  className={`relative shrink-0 pb-4 bg-transparent border-0 text-sm cursor-pointer transition-colors ${selected ? "font-semibold text-text-primary" : "text-text-tertiary hover:text-text-primary"}`}
                >
                  {uiLabel(
                    group.labelKey === "application"
                      ? "System"
                      : group.labelKey[0].toUpperCase() +
                          group.labelKey.slice(1),
                  )}
                  {selected && (
                    <motion.span
                      layoutId="settings-category-line"
                      className="absolute bottom-0 inset-x-0 h-[3px] rounded-full bg-text-primary"
                      transition={{ duration: 0.2 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="col-start-3 row-start-1 flex min-w-0 items-center justify-end gap-3">
            <input
              aria-label={t("settings.search_placeholder")}
              placeholder={uiLabel("Find a setting…")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-w-0 max-w-[150px] w-full mb-3 px-3 py-2 rounded-lg text-xs bg-white/5 text-text-primary border-0 outline-none"
            />
            <button
              type="button"
              aria-label={t("common.close") || "Close"}
              onClick={handleClose}
              className="mb-3 w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-white/10 active:scale-90 transition-all border-0 bg-transparent p-0 cursor-pointer"
            >
              <CloseLine size={18} />
            </button>
          </div>
        </div>
        <div
          className="flex items-center justify-center gap-1 rounded-full bg-black/15 p-1 mt-3 mx-auto w-fit max-w-full overflow-x-auto"
          role="tablist"
          aria-label={uiLabel("Settings tabs")}
        >
          {(
            filteredGroups.find((group) => group.ids.includes(activeTab))
              ?.ids || []
          ).map((id) => {
            const Icon = TAB_ICONS[id];
            return (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`relative isolate flex items-center justify-center gap-2 shrink-0 rounded-full px-4 py-2 text-xs border-0 cursor-pointer transition-colors ${activeTab === id ? "text-black" : "text-text-tertiary hover:text-text-primary"}`}
              >
                {activeTab === id && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    className="absolute inset-0 -z-10 rounded-full bg-white"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  />
                )}
                <Icon size={16} />
                {tabLabels[id]}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Right secondary frame: same roundness, inset with padding, darker ── */}
      <div className="flex-1 min-w-0 min-h-0 flex">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col rounded-[20px] bg-bg-primary/40 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-[24px] pt-[20px] pb-[16px] flex flex-col">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col"
            >
              <SettingsTabContent
                tab={activeTab}
                searchQuery={searchQuery}
              />
            </motion.div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
