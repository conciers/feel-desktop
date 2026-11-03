import { UserAvatar } from "@/shared/ui/UserAvatar";
import { useAuthStore } from "@/features/auth/store/authStore";
import { memo } from "react";
import { Link } from "react-router-dom";
import { useModalStore } from "@/features/library/store/modalStore";
import { SidebarNavItems } from "./SidebarNavItems";
import { SidebarSettingsButton } from "./SidebarSettingsButton";
import { cn } from "@/shared/lib";
import { useTheme } from "next-themes";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import {
  PLAYER_GLASS_SURFACE,
  playerGlassSurfaceStyle,
} from "@/shared/ui/playerGlassSurface";

export interface SidebarProps {
  searchOpen: boolean;
  onSearchToggle: () => void;
  horizontal?: boolean;
}

function Sidebar({
  searchOpen,
  onSearchToggle,
  horizontal = false,
}: SidebarProps) {
  const user = useAuthStore((s) => s.user);
  const opacity = usePersonalization((s) => s.playerOpacity);
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme
    ? resolvedTheme === "light"
    : typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "light";
  return (
    <div
      style={playerGlassSurfaceStyle(isLight, opacity)}
      className={cn(
        "feel-sidebar-surface rounded-xl grid overflow-hidden border-none",
        horizontal
          ? "absolute inset-0 w-full h-full grid-cols-[1fr_auto_1fr] grid-rows-1 pointer-events-none"
          : "h-full w-[58px] grid-rows-[1fr_auto_1fr]",
        PLAYER_GLASS_SURFACE,
      )}
    >
      <nav
        data-no-window-drag
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        aria-label="Main navigation"
        className={cn(
          "relative flex items-center gap-[20px] pointer-events-auto",
          horizontal
            ? "row-start-1 col-start-2 flex-row"
            : "row-start-2 flex-col",
        )}
      >
        <SidebarNavItems
          searchOpen={searchOpen}
          onSearchToggle={onSearchToggle}
        />
      </nav>

      <div
        data-no-window-drag
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        className={cn(
          "shrink-0 flex justify-center items-center gap-[20px] pointer-events-auto",
          horizontal
            ? "row-start-1 col-start-3 self-center justify-self-end pr-[142px] flex-row"
            : "row-start-3 self-end py-[16px] flex-col",
        )}
      >
        <SidebarSettingsButton />
        {user && (
          <Link
                draggable={false}
                onDragStart={(event) => event.preventDefault()}
            to="/profile"
            data-tour="profile"
            onClick={() => useModalStore.getState().closeSearch()}
            aria-label="Open your profile"
            title={user.displayName || user.username || "Profile"}
            className="relative p-0 rounded-full border-0 bg-transparent cursor-pointer transition-transform hover:scale-105 active:scale-95"
          >
            <UserAvatar user={user} size={32} />
            <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-bg-primary" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default memo(Sidebar);
