import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { sidebarNavItems } from "@/features/navigation/data/navigation";
import { useModalStore } from "@/features/library";
import { useTranslation } from "@/languages";
import { cn } from "@/shared/lib";
import { tapFeedback } from "~/native/haptics";
import { ProfileTab } from "./ProfileTab";

export function activeTab(pathname: string, searchOpen: boolean): string {
  if (searchOpen) return "search";
  if (pathname === "/") return "home";
  if (pathname.startsWith("/library")) return "library";
  if (pathname === "/profile" || pathname === "/social") return "profile";
  return "";
}

function scrollPageToTop() {
  const page = document.querySelector("[data-page]");
  if (!page) return;
  for (const element of [page, ...page.querySelectorAll<HTMLElement>("*")])
    if (element.scrollTop > 0) element.scrollTo({ top: 0, behavior: "smooth" });
}

export function TabBar({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { searchOpen, openSearch, closeSearch, openSettings, settingsOpen } =
    useModalStore();
  const current = settingsOpen ? "settings" : activeTab(pathname, searchOpen);

  const press = (id: string, href?: string) => {
    tapFeedback();
    if (id === "settings") return openSettings();
    if (id === "search") return searchOpen ? closeSearch() : openSearch();
    if (searchOpen) closeSearch();
    if (pathname === href) scrollPageToTop();
    else if (href) navigate(href);
  };

  return (
    <motion.nav
      initial={false}
      animate={{ height: compact ? 46 : 58 }}
      transition={{ type: "spring", stiffness: 380, damping: 34 }}
      className="relative flex items-stretch px-[6px]"
    >
      {sidebarNavItems.map(({ id, href, Icon }) => {
        const active = current === id;
        return (
          <button
            key={id}
            type="button"
            data-tour={id}
            aria-current={active ? "page" : undefined}
            onClick={() => press(id, href)}
            className={cn(
              "relative flex flex-1 flex-col items-center justify-center border-0 bg-transparent p-0 transition-colors duration-200",
              active ? "text-text-primary" : "text-text-tertiary",
            )}
          >
            {active && (
              <motion.span
                layoutId="tab-lens"
                className="feel-lens absolute inset-x-[3px] inset-y-[6px] rounded-[18px]"
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
              />
            )}
            <motion.span
              className="relative"
              animate={{
                y: active && !compact ? -1 : 0,
                scale: active ? 1.06 : 1,
              }}
              whileTap={{ scale: 0.82 }}
              transition={{ type: "spring", stiffness: 480, damping: 20 }}
            >
              <Icon size={23} />
            </motion.span>
            <motion.span
              aria-hidden={compact}
              initial={false}
              animate={{
                height: compact ? 0 : 14,
                opacity: compact ? 0 : 1,
                marginTop: compact ? 0 : 2,
              }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative overflow-hidden text-[10.5px] font-[550] leading-[14px] tracking-tight"
            >
              {t(`common.sidebar.${id}`)}
            </motion.span>
          </button>
        );
      })}
      <ProfileTab active={current === "profile"} />
    </motion.nav>
  );
}
