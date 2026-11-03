import { useNavigate } from "react-router-dom";
import { LuGlobe, LuUserRound } from "react-icons/lu";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useModalStore } from "@/features/library/store/modalStore";
export function SidebarProfile({
  horizontal = false,
}: {
  horizontal?: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  if (!user) return null;
  const go = (path: string) => {
    useModalStore.getState().closeSearch();
    navigate(path);
  };
  return (
    <DropdownMenu
      side={horizontal ? "bottom" : "top"}
      align="end"
      trigger={
        <button
          type="button"
          data-tour="profile"
          aria-label="Open profile menu"
          className="relative p-0 rounded-full border-0 bg-transparent cursor-pointer transition-transform hover:scale-105 active:scale-95"
        >
          <UserAvatar user={user} size={32} />
          <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-bg-primary" />
        </button>
      }
      items={[
        {
          id: "profile",
          label: "Your profile",
          icon: <LuUserRound size={17} />,
          onClick: () => go("/profile"),
        },
        {
          id: "social",
          label: "Friends & rooms",
          icon: <LuGlobe size={17} />,
          onClick: () => go("/social"),
        },
      ]}
    />
  );
}
