import { useAuthStore } from "@/features/auth/store/authStore";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { ProfileName } from "@/shared/ui/ProfileName";
export function HomeGreeting() {
  const user = useAuthStore((s) => s.user);
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <h1 className="flex items-center flex-wrap gap-2 text-2xl font-semibold tracking-tight px-5 pt-5 pb-2 m-0">
      {greeting},{" "}
      <span className="inline-flex items-center gap-2">
        <UserAvatar user={user} size={27} />
        <ProfileName user={user} />
      </span>
    </h1>
  );
}
