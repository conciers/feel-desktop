import { useUiLabel } from "@/languages/UiText";
import { LuYoutube } from "react-icons/lu";
import { ConnectivityTab } from "./tabs/ConnectivityTab";
import { CustomTab } from "./tabs/CustomTab";
import { ProfileName } from "@/shared/ui/ProfileName";
import { AccountTab } from "./tabs/AccountTab";
import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import {
  CloseLine,
  Search2Line,
  CloseCircleFill,
  ExitLine,
  DiscordFill,
  KeyboardLine,
  Link2Line,
} from "@mingcute/react";
import {
  Play,
  Palette,
  InfoCircle,
  Database,
  Widget5,
} from "@solar-icons/react";
import Dialog from "@/shared/ui/Dialog";
import { UserAvatar } from "@/shared/ui";
import { useScrollFade } from "@/shared/hooks";
import { useTranslation, getTranslationsForAllLocales } from "@/languages";
import { useModalStore } from "@/features/library";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { useAuthStore } from "@/features/auth";
import { userDisplayName } from "@/entities/user";
import {
  PlaybackTab,
  ShortcutsTab,
  AppearanceTab,
  StorageTab,
  AboutTab,
  OverlayTab,
  DiscordTab,
  YoutubeTab,
} from "./tabs";

type TabId =
  | "Profile"
  | "Sign-in"
  | "Devices"
  | "Statistics"
  | "Playback"
  | "Shortcuts"
  | "Overlay"
  | "Discord"
  | "Youtube"
  | "Appearance"
  | "Custom"
  | "Storage"
  | "About";

const navGroupClass =
  "flex flex-col gap-[1px] rounded-[14px] bg-bg-surface/70 p-[4px] dark:bg-white/[0.06]";

const TAB_ICONS: Record<TabId, React.ComponentType<any>> = {
  Profile: InfoCircle,
  "Sign-in": InfoCircle,
  Devices: Widget5,
  Statistics: Play,
  Playback: Play,
  Shortcuts: KeyboardLine,
  Overlay: Widget5,
  Discord: DiscordFill,
  Youtube: LuYoutube,
  Appearance: Palette,
  Custom: Palette,
  Storage: Database,
  About: InfoCircle,
};

type TabGroupKey =
  | "account"
  | "player"
  | "interface"
  | "services"
  | "integrations"
  | "application";

const TAB_GROUPS: { labelKey: TabGroupKey; ids: TabId[] }[] = [
  { labelKey: "account", ids: ["Profile", "Sign-in", "Devices", "Statistics"] },
  { labelKey: "interface", ids: ["Appearance", "Custom", "Overlay"] },
  { labelKey: "player", ids: ["Playback", "Shortcuts"] },
  { labelKey: "integrations", ids: ["Youtube", "Discord"] },
  { labelKey: "application", ids: ["Storage", "About"] },
];

const SETTING_ITEMS: { tabId: TabId; titleKey: string; descKey?: string }[] = [
  // Playback
  {
    tabId: "Playback",
    titleKey: "settings.autoplay_similar.title",
    descKey: "settings.autoplay_similar.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.track_double_click.title",
    descKey: "settings.track_double_click.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.default_playback_context.title",
    descKey: "settings.default_playback_context.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.audio.pause_on_device_change.title",
    descKey: "settings.audio.pause_on_device_change.description",
  },

  // Shortcuts
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.global_section",
    descKey: "settings.shortcuts.global_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.main_app_section",
    descKey: "settings.shortcuts.main_app_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.miniplayer_section",
    descKey: "settings.shortcuts.miniplayer_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.toggle_overlay",
    descKey: "settings.shortcuts.toggle_overlay_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.quick_like_song",
    descKey: "settings.shortcuts.quick_like_song_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.play_pause",
    descKey: "settings.shortcuts.play_pause_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.next_track",
    descKey: "settings.shortcuts.next_track_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.prev_track",
    descKey: "settings.shortcuts.prev_track_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.like_track",
    descKey: "settings.shortcuts.like_track_desc",
  },

  // Overlay
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.position.title",
    descKey: "settings.overlay.position.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.show_lyrics.title",
    descKey: "settings.overlay.show_lyrics.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.auto_show_on_minimize.title",
    descKey: "settings.overlay.auto_show_on_minimize.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.always_on_top.title",
    descKey: "settings.overlay.always_on_top.description",
  },

  // Discord
  {
    tabId: "Discord",
    titleKey: "settings.discord.enable.title",
    descKey: "settings.discord.enable.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_timeline.title",
    descKey: "settings.discord.show_timeline.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_artwork.title",
    descKey: "settings.discord.show_artwork.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_artist_image.title",
    descKey: "settings.discord.show_artist_image.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_paused.title",
    descKey: "settings.discord.show_paused.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_button.title",
    descKey: "settings.discord.show_button.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_download_button.title",
    descKey: "settings.discord.show_download_button.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.account_playback.title",
    descKey: "settings.youtube.account_playback.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.prompt_sign_in.title",
    descKey: "settings.youtube.prompt_sign_in.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.sync_library.title",
    descKey: "settings.youtube.sync_library.description",
  },

  // Appearance
  {
    tabId: "Appearance",
    titleKey: "settings.language.label",
    descKey: "settings.language.description",
  },
  {
    tabId: "Appearance",
    titleKey: "settings.theme.title",
    descKey: "settings.theme.description",
  },

  // Storage
  {
    tabId: "Storage",
    titleKey: "settings.storage.title",
    descKey: "settings.storage.description",
  },
  { tabId: "Storage", titleKey: "settings.storage.usage_title" },
  {
    tabId: "Storage",
    titleKey: "settings.storage.open_folder",
    descKey: "settings.storage.open_folder_description",
  },

  // About
  {
    tabId: "About",
    titleKey: "settings.about.feel",
    descKey: "common.app.version",
  },
  { tabId: "About", titleKey: "settings.notifications.test_button" },
];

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

  const tabLabels: Record<TabId, string> = {
    Profile: uiLabel("Profile"),
    "Sign-in": uiLabel("Sign-in"),
    Devices: uiLabel("Devices"),
    Statistics: uiLabel("Statistics"),
    Playback: t("settings.tabs.playback"),
    Shortcuts: t("settings.tabs.shortcuts") || "Shortcuts",
    Overlay: t("settings.tabs.overlay") || "Overlay",
    Discord: t("settings.tabs.discord") || "Discord RPC",
    Youtube: "YouTube",
    Appearance: t("settings.tabs.appearance"),
    Custom: t("settings.custom.title"),
    Storage: t("settings.tabs.storage"),
    About: t("settings.tabs.about"),
  };

  const tabDescriptions: Record<TabId, string> = {
    Profile: "",
    "Sign-in": "Your sign-in details.",
    Devices: "Your current device and account sessions.",
    Statistics: "Your listening, in numbers.",
    Playback: t("settings.playback.description"),
    Shortcuts:
      t("settings.shortcuts.description") ||
      "System-wide and player keyboard shortcuts.",
    Overlay:
      t("settings.overlay.description") ||
      "Desktop overlay behavior, position and lyrics display.",
    Discord:
      t("settings.discord.description") ||
      "Show what you're listening to on Discord with artwork, artist badge and progress bar.",
    Youtube: "Connect your YouTube account.",
    Appearance: t("settings.theme.description"),
    Custom: "Background Cover Visualizer Cursor Slider Library Presets",
    Storage: t("settings.storage.description"),
    About: t("settings.about.tagline"),
  };

  const matchingTabIds = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const query = searchQuery.toLowerCase().trim();
    const set = new Set<TabId>();

    const TAB_LABEL_KEYS: Record<TabId, string> = {
      Profile: "Profile",
      "Sign-in": "Sign-in email password",
      Devices: "Devices sessions",
      Statistics: "Statistics artists tracks hours listens",
      Playback: "settings.tabs.playback",
      Shortcuts: "settings.tabs.shortcuts",
      Overlay: "settings.tabs.overlay",
      Discord: "settings.tabs.discord",
      Youtube: "settings.tabs.youtube",
      Appearance: "settings.theme.title",
      Custom: "settings.custom.title",
      Storage: "settings.tabs.storage",
      About: "settings.tabs.about",
    };

    const TAB_DESC_KEYS: Record<TabId, string> = {
      Profile: "Profile",
      "Sign-in": "Sign-in email password",
      Devices: "Devices sessions",
      Statistics: "Statistics artists tracks hours listens",
      Playback: "settings.playback.description",
      Shortcuts: "settings.shortcuts.description",
      Overlay: "settings.overlay.description",
      Discord: "settings.discord.description",
      Youtube: "settings.youtube.description",
      Appearance: "settings.theme.description",
      Custom: "settings.custom.categories",
      Storage: "settings.storage.description",
      About: "settings.about.tagline",
    };

    (Object.keys(TAB_LABEL_KEYS) as TabId[]).forEach((tabId) => {
      const texts = [
        tabId,
        tabLabels[tabId],
        tabDescriptions[tabId],
        TAB_DESC_KEYS[tabId],
        ...getTranslationsForAllLocales(TAB_LABEL_KEYS[tabId]),
        ...getTranslationsForAllLocales(TAB_DESC_KEYS[tabId]),
      ];
      if (texts.some((txt) => txt.toLowerCase().includes(query))) {
        set.add(tabId);
      }
    });

    SETTING_ITEMS.forEach((item) => {
      const texts = [
        ...getTranslationsForAllLocales(item.titleKey),
        ...(item.descKey ? getTranslationsForAllLocales(item.descKey) : []),
      ];
      if (texts.some((txt) => txt.toLowerCase().includes(query))) {
        set.add(item.tabId);
      }
    });

    return set;
  }, [searchQuery]);

  const filteredGroups = useMemo(() => {
    if (!matchingTabIds) return TAB_GROUPS;

    return TAB_GROUPS.map((group) => {
      const ids = group.ids.filter((id) => matchingTabIds.has(id));
      return { ...group, ids };
    }).filter((group) => group.ids.length > 0);
  }, [matchingTabIds]);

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
              {(
                ["Profile", "Sign-in", "Devices", "Statistics"] as string[]
              ).includes(activeTab) && (
                <AccountTab
                  section={
                    activeTab as
                      "Profile" | "Sign-in" | "Devices" | "Statistics"
                  }
                />
              )}
              {activeTab === "Playback" && (
                <PlaybackTab searchQuery={searchQuery} />
              )}
              {activeTab === "Shortcuts" && (
                <ShortcutsTab searchQuery={searchQuery} />
              )}
              {activeTab === "Overlay" && (
                <OverlayTab searchQuery={searchQuery} />
              )}
              {activeTab === "Discord" && (
                <DiscordTab searchQuery={searchQuery} />
              )}
              {activeTab === "Youtube" && (
                <ConnectivityTab searchQuery={searchQuery} />
              )}
              {activeTab === "Appearance" && (
                <AppearanceTab searchQuery={searchQuery} />
              )}
              {activeTab === "Custom" && <CustomTab />}
              {activeTab === "Storage" && (
                <StorageTab searchQuery={searchQuery} />
              )}
              {activeTab === "About" && <AboutTab searchQuery={searchQuery} />}
            </motion.div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
