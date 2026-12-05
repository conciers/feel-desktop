import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { ProfileName } from "@/shared/ui/ProfileName";
import {
  PlayerMorphIcon,
  ICON_PLAY,
} from "@/features/player/ui/morphPlayerIcons";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useListeningStats } from "@/features/settings/store/listeningStatsStore";
import { api, toClientTrack } from "@/shared/api";
import type { Track } from "@/shared/types";
import { playerEngine } from "@/features/player";
import { UserAvatar } from "@/shared/ui/UserAvatar";
export function MyWave() {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user),
    count = useListeningStats(
      (s) =>
        Object.values(s.accounts[user?.id || ""] || {}).filter(
          (t) => t.listens > 0,
        ).length,
    );
  const [seeds, setSeeds] = useState<Track[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    if (!user) {
      setSeeds([]);
      return;
    }
    void api
      .getHistory(undefined, 100)
      .then((res) => {
        if (!live) return;
        const seen = new Set<string>();
        setSeeds(
          res.items
            .filter((item) => {
              if (seen.has(item.track.id)) return false;
              seen.add(item.track.id);
              return true;
            })
            .map((item) => toClientTrack(item.track)),
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user?.id, count]);
  const [activeSeed, setActiveSeed] = useState(0);
  async function play() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const selected = [
        seeds[activeSeed] || seeds[0],
        ...seeds
          .filter((_, i) => i !== activeSeed)
          .sort(() => Math.random() - 0.5)
          .slice(0, 2),
      ];
      const result = await Promise.allSettled(
        selected.map((seed) =>
          api.getRadio(seed.id, { k: 20, history: seeds.map((t) => t.id) }),
        ),
      );
      const rows = result.map((r) =>
        r.status === "fulfilled"
          ? r.value.items.map((t) => toClientTrack(t))
          : [],
      );
      const queue: Track[] = [],
        seen = new Set(seeds.map((t) => t.id));
      for (let i = 0; i < 20; i++)
        for (const tracks of rows) {
          const track = tracks[i];
          if (track && !seen.has(track.id)) {
            seen.add(track.id);
            queue.push(track);
          }
        }
      if (!queue.length)
        throw new Error("Could not build your wave. Try again in a moment.");
      await playerEngine.playTrack(
        queue[0],
        queue.slice(0, 40),
        "radio:my-wave",
        seeds[0]?.coverUrl,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not play your wave.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="px-6 pt-5 pb-4">
      {seeds.length > 5 && (
        <div className="relative isolate overflow-hidden rounded-3xl p-7 min-h-48 mb-7 flex items-center gap-6 bg-white/[.035]">
          {seeds[0]?.coverUrl && (
            <img
              src={(seeds[activeSeed] || seeds[0]).coverUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover blur-3xl opacity-25 -z-10"
            />
          )}
          <div className="flex -space-x-12 shrink-0">
            {seeds.slice(0, 3).map((track, i) => (
              <img
                key={track.id}
                src={track.coverUrl}
                alt=""
                className="h-32 w-28 rounded-2xl object-cover shadow-xl border-2 border-black/20"
                style={{ transform: `rotate(${(i - 1) * 8}deg)` }}
              />
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 font-montserrat text-5xl leading-[.95] font-bold tracking-tight">
              <UiText id="6e92a15d5dd7" />
              <br />
              <UiText id="d7ce74466d54" />
            </h1>
            <p className="mb-0 text-xs text-text-secondary">
              <UiText id="0e3da2cbd385" />
            </p>
          </div>
          <div className="hidden sm:flex flex-col gap-3">
            {seeds
              .slice(0, 3)
              .filter((_, i) => i !== activeSeed)
              .slice(0, 2)
              .map((track) => (
                <button
                  type="button"
                  key={track.id}
                  aria-label={`Base My wave on ${track.title}`}
                  title={track.title}
                  onClick={() => setActiveSeed(seeds.indexOf(track))}
                  className="h-14 w-14 p-0 overflow-hidden rounded-2xl border border-white/10 bg-transparent cursor-pointer transition-transform hover:scale-110 active:scale-95"
                >
                  <img
                    src={track.coverUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
          </div>
          <button
            aria-label={uiLabel("Play My wave")}
            onClick={() => void play()}
            disabled={busy}
            className="h-16 w-16 rounded-full border-0 bg-text-primary text-bg-primary text-3xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {busy ? "…" : <PlayerMorphIcon icon={ICON_PLAY} size={30} />}
          </button>
        </div>
      )}
      <div className="flex items-center gap-3">
        <UserAvatar user={user} size={36} />
        <h2 className="m-0 text-xl font-semibold">
          {new Date().getHours() < 12
            ? uiLabel("Good morning")
            : new Date().getHours() < 18
              ? uiLabel("Good afternoon")
              : uiLabel("Good evening")}
          , <ProfileName user={user} />
        </h2>
      </div>
      <p role="status" className="text-sm text-text-secondary">
        {message ||
          (seeds.length <= 5
            ? uiLabel(
                "Your wave unlocks after you listen to more than five different songs.",
              )
            : "")}
      </p>
    </section>
  );
}
