import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { SignInPanel } from "./SignInPanel";
import { BannerCropDialog } from "./BannerCropDialog";
import { ProfileBanner } from "@/shared/ui/ProfileBanner";
import { customMedia } from "@/shared/media/customMedia";
import { MEDIA_FILE_ACCEPT, prepareMedia } from "@/shared/media/mediaFiles";
import { ListeningStatistics } from "./ListeningStatistics";
import { DiscordFill } from "@mingcute/react";
import { ProfileName } from "@/shared/ui/ProfileName";
import { DevicesPanel } from "./DevicesPanel";
import { ProfileDecorations } from "./ProfileDecorations";
import { useEffect, useState, useRef } from "react";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { avatarFromFile } from "@/features/auth/lib/avatarUpload";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useListeningStats } from "../../store/listeningStatsStore";

const fieldClass =
  "w-full rounded-xl border border-border-primary bg-bg-panel px-4 py-3 text-text-primary outline-none focus:border-text-secondary";
export function AccountTab({
  section,
}: {
  section: "Profile" | "Sign-in" | "Devices" | "Statistics";
}) {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const [name, setName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [discordUsername, setDiscordUsername] = useState(
    user?.profileStyle?.discordUsername ?? "",
  );
  useEffect(() => {
    setDiscordUsername(user?.profileStyle?.discordUsername ?? "");
  }, [user?.id, user?.profileStyle?.discordUsername]);
  const [bio, setBio] = useState(user?.bio ?? "");
  const [avatar, setAvatar] = useState(user?.avatarUrl ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  useEffect(() => {
    setName(user?.displayName ?? "");
    setUsername(user?.username ?? "");
    setBio(user?.bio ?? "");
    setAvatar(user?.avatarUrl ?? "");
  }, [user?.id, user?.displayName, user?.username, user?.bio, user?.avatarUrl]);
  const accounts = useListeningStats((s) => s.accounts);
  const tracks = Object.values(accounts[user?.id ?? ""] ?? {});
  const seconds = tracks.reduce((sum, track) => sum + track.seconds, 0);
  const listens = tracks.reduce((sum, track) => sum + track.listens, 0);
  const artists: Record<string, number> = {};
  for (const track of tracks)
    artists[track.artist] = (artists[track.artist] ?? 0) + track.seconds;
  if (!user)
    return (
      <p>
        <UiText id="6aa9f829074c" />
      </p>
    );
  if (section === "Profile")
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          try {
            await updateProfile({
              displayName: name.trim(),
              username: username.trim(),
              bio: bio.trim(),
              avatarUrl: avatar.trim() || null,
              profileStyle: {
                ...user.profileStyle,
                discordUsername: discordUsername.trim(),
              },
            });
            setMessage("Profile saved.");
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : "Could not save profile.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div
          id="settings-identity"
          className="feel-glass rounded-2xl overflow-hidden"
        >
          <label className="group block h-32 cursor-pointer relative overflow-hidden">
            <ProfileBanner
              userId={user.id}
              preview={user.profileStyle?.banner}
            />
            <span className="absolute left-3 bottom-3 rounded-full bg-black/40 px-3 py-2 text-xs text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
              <UiText id="0ad38169fc33" />
            </span>
            {user.profileStyle?.banner && (
              <button
                type="button"
                title={uiLabel("Remove banner")}
                aria-label={uiLabel("Remove banner")}
                className="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-2 text-xs text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    await updateProfile({
                      profileStyle: { ...user.profileStyle, banner: "" },
                    });
                    await customMedia(`profile-banner-${user.id}`, null);
                    window.dispatchEvent(new Event("feel:custom-media"));
                  } catch {
                    setMessage("Could not remove banner.");
                  }
                }}
              >
                <UiText id="c8da6e814abf" />
              </button>
            )}
            <input
              hidden
              type="file"
              accept={MEDIA_FILE_ACCEPT}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  setMessage("Processing banner…");
                  setBannerFile(await prepareMedia(file));
                  setMessage("");
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : "Could not process banner.",
                  );
                }
              }}
            />
          </label>
          {bannerFile && (
            <BannerCropDialog
              file={bannerFile}
              onClose={() => setBannerFile(null)}
              onSave={async (banner, animation) => {
                const key = `profile-banner-${user.id}`;
                const previous = await customMedia(key);
                await customMedia(key, animation || null);
                try {
                  await updateProfile({
                    profileStyle: { ...user.profileStyle, banner },
                  });
                } catch (error) {
                  await customMedia(key, previous || null);
                  throw error;
                }
                window.dispatchEvent(new Event("feel:custom-media"));
              }}
            />
          )}
          <div className="p-6 flex items-center gap-5">
            <div className="relative group shrink-0">
              <button
                disabled={busy}
                type="button"
                onClick={() => avatarInput.current?.click()}
                aria-label={uiLabel("Change profile picture")}
                className="relative group border-0 rounded-full bg-transparent p-0 cursor-pointer"
              >
                <UserAvatar user={{ ...user, avatarUrl: avatar }} size={88} />
                <span className="absolute inset-0 rounded-full bg-black/50 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <UiText id="ed5690c3ae64" />
                </span>
              </button>
              {avatar && (
                <button
                  type="button"
                  title={uiLabel("Remove profile picture")}
                  aria-label={uiLabel("Remove profile picture")}
                  className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/80 px-3 py-1.5 text-[10px] text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                  onClick={async () => {
                    try {
                      await updateProfile({ avatarUrl: null });
                      setAvatar("");
                    } catch {
                      setMessage("Could not remove profile picture.");
                    }
                  }}
                >
                  <UiText id="3cba7c1e2693" />
                </button>
              )}
            </div>
            <input
              ref={avatarInput}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/gif"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setBusy(true);
                setMessage("");
                try {
                  const data = await avatarFromFile(file);
                  await updateProfile({ avatarUrl: data });
                  setAvatar(data);
                  setMessage("Profile picture updated.");
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : "Could not upload photo.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            />
            <div className="min-w-0">
              <h3 className="m-0 text-2xl font-semibold truncate">
                <ProfileName user={user} />
              </h3>
              <p className="flex items-center gap-2 flex-wrap text-sm text-text-secondary mt-1 mb-2">
                @{user.username}
                {user.profileStyle?.discordUsername && (
                  <>
                    <span aria-hidden="true">·</span>
                    <DiscordFill size={15} />
                    <span>{user.profileStyle.discordUsername}</span>
                  </>
                )}
              </p>
              <span className="text-xs text-text-secondary">
                <UiText id="0038ec0590af" />
              </span>
            </div>
          </div>
          <div className="px-6 pb-6 space-y-4">
            {[
              ["Display name", name, setName],
              ["Username", username, setUsername],
            ].map(([label, value, setter]) => (
              <label
                key={label as string}
                className="flex flex-col gap-2 text-sm"
              >
                {uiLabel(label as string)}
                <input
                  className={fieldClass}
                  value={value as string}
                  onChange={(e) =>
                    (setter as (value: string) => void)(e.target.value)
                  }
                  maxLength={label === "Avatar URL" ? 2048 : 100}
                />
              </label>
            ))}
            <label className="flex flex-col gap-2 text-sm">
              <UiText id="9ec6be3af2ce" />
              <input
                className={fieldClass}
                value={discordUsername}
                onChange={(event) => setDiscordUsername(event.target.value)}
                placeholder={uiLabel("your.username")}
                maxLength={32}
              />
            </label>
            <label className="flex flex-col gap-2 text-sm">
              <UiText id="b31fc969b488" />
              <textarea
                className={fieldClass}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={500}
                rows={3}
              />
            </label>
            <button
              disabled={busy}
              type="submit"
              className="self-start px-5 py-3 rounded-xl bg-text-primary text-bg-primary border-0 cursor-pointer disabled:opacity-50"
            >
              {busy ? uiLabel("Saving…") : uiLabel("Save profile")}
            </button>
            <p role="status">{message}</p>
            <ProfileDecorations />
          </div>
        </div>
      </form>
    );
  if (section === "Sign-in") return <SignInPanel />;
  if (section === "Devices") return <DevicesPanel />;
  return <ListeningStatistics />;
}
