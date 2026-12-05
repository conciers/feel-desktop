import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { usePinnedTrack } from "../pinnedTrack";
import SongCardWithMenu from "@/features/player/ui/SongCardWithMenu";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { useEffect, useState } from "react";
import { DiscordFill, Edit2Line } from "@mingcute/react";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useModalStore } from "@/features/library/store/modalStore";
import { ProfileName } from "@/shared/ui/ProfileName";
import { ProfileBanner } from "@/shared/ui/ProfileBanner";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { usePageBackdrop } from "@/shared/lib";
import { api } from "@/shared/api";
import type { UserProfile } from "@/shared/contracts/users";
import { ListeningStatistics } from "@/features/settings/ui/tabs/ListeningStatistics";

export default function ProfilePage() {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user);
  const pinned = usePinnedTrack((s) => (user ? s.tracks[user.id] : undefined));
  const [details, setDetails] = useState<UserProfile | null>(null);
  usePageBackdrop(user?.profileStyle?.banner || user?.avatarUrl || undefined);
  useEffect(() => {
    setDetails(null);
    if (!user?.id) return;
    let live = true;
    api
      .getUserProfile(user.id)
      .then((profile) => {
        if (live) setDetails(profile);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user?.id]);
  if (!user) return null;
  const banner = user.profileStyle?.banner;
  return (
    <div className="h-full overflow-y-auto overflow-x-hidden pt-(--page-inset-top) pb-(--page-inset-bottom)">
      <div className="mx-auto w-full max-w-5xl p-5 sm:p-8 space-y-8">
        <section
          aria-label={uiLabel("Your profile")}
          className="feel-glass rounded-3xl overflow-hidden"
        >
          <div className="relative h-44 sm:h-56 overflow-hidden">
            <ProfileBanner userId={user.id} preview={banner} />
          </div>
          <div className="px-6 sm:px-8 pb-8">
            <div className="flex items-end justify-between gap-4 -mt-12 relative">
              <div className="rounded-full p-1.5 bg-bg-primary">
                <UserAvatar user={user} size={100} />
              </div>
              <button
                type="button"
                onClick={() => {
                  useModalStore.getState().closeSearch();
                  window.dispatchEvent(new Event("feel:edit-profile"));
                }}
                className="flex items-center gap-2 rounded-full px-5 py-2.5 bg-white/10 border border-white/10 text-sm text-text-primary cursor-pointer hover:bg-white/15 transition-colors"
              >
                <Edit2Line size={16} />
                <UiText id="15141eab3a28" />
              </button>
            </div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-5 mb-2 break-words">
              <ProfileName user={user} />
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
              <span>@{user.username || uiLabel("user")}</span>
              {user.profileStyle?.discordUsername && (
                <>
                  <span aria-hidden="true">·</span>
                  <DiscordFill size={16} />
                  <span>{user.profileStyle.discordUsername}</span>
                </>
              )}
            </div>
            <p className="mt-5 mb-0 max-w-2xl whitespace-pre-wrap break-words text-sm leading-relaxed text-text-secondary">
              {user.bio || uiLabel("No bio yet.")}
            </p>
            {details && (
              <div className="flex flex-wrap gap-5 mt-5 text-xs text-text-secondary">
                <span>
                  <strong className="text-text-primary">
                    {details.followersCount}
                  </strong>{" "}
                  <UiText id="09322a111202" />
                </span>
                <span>
                  <strong className="text-text-primary">
                    {details.followingCount}
                  </strong>{" "}
                  <UiText id="6cbf68c50f73" />
                </span>
              </div>
            )}
          </div>
        </section>
        {pinned && (
          <section className="feel-glass rounded-3xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold m-0">
                <UiText id="c03a01fec93d" />
              </h2>
              <button
                type="button"
                className="text-xs text-text-secondary cursor-pointer bg-transparent border-0"
                onClick={() => usePinnedTrack.getState().pin(user.id, null)}
              >
                <UiText id="2eba6a03b89a" />
              </button>
            </div>
            <SongCardWithMenu
              {...pinned}
              onPlay={() => playerEngine.playTrack(pinned, [pinned], "profile")}
            />
          </section>
        )}
        <section
          aria-label={uiLabel("Listening statistics")}
          className="feel-glass rounded-3xl p-6 sm:p-8"
        >
          <h2 className="text-xl font-semibold mt-0 mb-6">
            <UiText id="f62ffc55a628" />
          </h2>
          <ListeningStatistics />
        </section>
      </div>
    </div>
  );
}
