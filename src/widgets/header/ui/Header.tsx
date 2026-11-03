import { forwardRef, memo, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftLine } from "@mingcute/react";
import { useTranslation } from "@/languages";
import { motion } from "framer-motion";
import WindowControls, {
  WINDOW_CONTROLS_LAYOUT_ID,
  WINDOW_CONTROLS_MORPH,
} from "@/features/navigation/ui/WindowControls";
import logo from "@/assets/logo.svg";
import { cn } from "@/shared/lib";
import { usePersonalization } from "@/features/settings/store/personalizationStore";
import Sidebar from "@/widgets/sidebar/ui/Sidebar";

const BACK_BUTTON_ROUTES = [
  "/library/playlist",
  "/library/local",
  "/artist",
  "/collection",
  "/profile",
];

function BackButton() {
  const navigate = useNavigate();
  const index = window.history.state?.idx ?? 0;
  return (
    <div
      data-no-window-drag
      className="flex h-[38px] items-center gap-1 rounded-[10px] bg-bg-glass backdrop-blur-[20px] px-1"
    >
      <button
        type="button"
        aria-label="Back"
        disabled={index <= 0}
        onClick={() => navigate(-1)}
        className="h-8 w-7 grid place-items-center rounded-lg bg-transparent border-0 text-text-primary cursor-pointer disabled:opacity-25 hover:bg-white/10"
      >
        <ArrowLeftLine size={17} />
      </button>
      <button
        type="button"
        aria-label="Forward"
        onClick={() => navigate(1)}
        className="h-8 w-7 grid place-items-center rounded-lg bg-transparent border-0 text-text-primary cursor-pointer hover:bg-white/10"
      >
        <ArrowLeftLine size={17} className="rotate-180" />
      </button>
    </div>
  );
}

export interface HeaderProps {
  searchOpen?: boolean;
  onSearchToggle?: () => void;
  className?: string;
}

export const Header = forwardRef<HTMLElement, HeaderProps>(function Header(
  { className, searchOpen = false, onSearchToggle },
  ref,
) {
  const { pathname } = useLocation();
  const topNavigation = usePersonalization((s) => s.sidebarPosition === "top");
  const showBack = BACK_BUTTON_ROUTES.includes(pathname);

  return (
    <header
      ref={ref}
      data-window-drag
      className={cn(
        "relative z-45 w-full shrink-0 select-none bg-transparent h-[50px] flex items-center justify-between",
        className,
      )}
    >
      {topNavigation && (
        <Sidebar
          horizontal
          searchOpen={searchOpen}
          onSearchToggle={onSearchToggle || (() => {})}
        />
      )}
      <div className="relative z-10 w-[58px] h-full flex items-center justify-center shrink-0">
        <Link
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          to="/"
          data-no-window-drag
          title="Feel"
          className="flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <img
            src={logo}
            alt="Feel"
            width={39}
            height={30}
            className="h-[30px] w-auto object-contain theme-logo invert dark:invert-0 select-none"
            draggable={false}
          />
        </Link>
      </div>

      {showBack && (
        <div className="relative z-10 flex-1 min-w-0 flex items-center pl-[22px] pointer-events-none [&>div]:pointer-events-auto">
          <BackButton />
        </div>
      )}

      <div className="relative z-10 flex items-center gap-[8px] mr-[6px] shrink-0">
        <motion.div
          layoutId={WINDOW_CONTROLS_LAYOUT_ID}
          transition={WINDOW_CONTROLS_MORPH}
          data-no-window-drag
          data-no-tooltip="true"
          className="h-[38px] flex items-center gap-[2px] px-[4px] rounded-[10px] shrink-0 bg-bg-glass backdrop-blur-[20px]"
        >
          <WindowControls bare />
        </motion.div>
      </div>
    </header>
  );
});

export default memo(Header);
