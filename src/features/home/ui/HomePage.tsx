import { HomeCharts } from "./HomeCharts";
import { useDiscoverySections } from "../hooks/useDiscoverySections";
import { useState, useEffect } from "react";
import PopularTracksSection from "./PopularTracksSection";
import { HomeGreeting } from "./HomeGreeting";
import DailyMixCard from "./DailyMixCard";
import { PopularItemCard } from "./PopularTracksSection";
import ScrollableRow from "@/shared/ui/ScrollableRow";
import HomePageSkeleton from "./HomePageSkeleton";
import { usePopularTracksAllTime } from "../hooks/usePopularTracks";
import { useListeningNow } from "../hooks/useListeningNow";
import ListeningNowSection from "./ListeningNowSection";
import { useRecentlyPlayed } from "../hooks/useRecentlyPlayed";
import { useDailyMixes } from "../hooks/useDailyMixes";
import { useMostSaved, usePopularAlbums } from "../hooks/useExploreCollections";
import { useTranslation } from "@/languages";
import { usePageBackdrop } from "@/shared/lib";
import { useHomeBackdrop } from "../hooks/useHomeBackdrop";
import { AlbumFill, BookmarkFill, FireFill, TrophyFill } from "@mingcute/react";

export default function HomePage() {
  const { t } = useTranslation();

  const { tracks: listeningNow, isLoading: tracksLoading } = useListeningNow();
  const { data: popularTracksAllTime, isLoading: allTimeLoading } =
    usePopularTracksAllTime(20);
  const { data: recentlyPlayed, isLoading: recentLoading } =
    useRecentlyPlayed(20);
  const { items: popularAlbums, isLoading: albumsLoading } = usePopularAlbums();
  const { items: mostSaved, isLoading: savedLoading } = useMostSaved();
  const { data: dailyMixes, isLoading: mixesLoading } = useDailyMixes();
  const discovery = useDiscoverySections(dailyMixes);
  const hasMixes = dailyMixes.length > 0;
  const firstAlbum = popularAlbums[0];
  const firstAlbumCover =
    firstAlbum?.type === "album" ? firstAlbum.item.coverUrl : undefined;
  const homeBackdrop = useHomeBackdrop(dailyMixes);
  const usesMixBackdrop = hasMixes || mixesLoading;
  usePageBackdrop(
    usesMixBackdrop
      ? homeBackdrop.backdrop
      : firstAlbumCover || listeningNow[0]?.coverUrl || undefined,
    usesMixBackdrop ? { blur: 56, dim: 0.22 } : undefined,
  );

  const hasMixesSlot = hasMixes || mixesLoading;
  const isDataLoading =
    tracksLoading ||
    allTimeLoading ||
    recentLoading ||
    albumsLoading ||
    savedLoading;

  const isReady = !isDataLoading;
  const [skeletonExited, setSkeletonExited] = useState(() => !isDataLoading);

  useEffect(() => {
    if (isReady && !skeletonExited) {
      const timer = setTimeout(() => {
        setSkeletonExited(true);
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isReady, skeletonExited]);

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-transparent pt-(--page-inset-top) pb-(--page-inset-bottom)">
      <div className="relative z-1 grid grid-cols-1 items-start w-full">
        {isReady && (
          <div className="col-start-1 row-start-1 w-full pb-[16px]">
            <HomeGreeting />
            {(hasMixes || recentlyPlayed.length > 0) && (
              <ScrollableRow className="flex gap-5 px-5 pt-1 pb-3 overflow-x-auto">
                {dailyMixes.slice(0, 1).map((mix) => (
                  <DailyMixCard key={mix.id} mix={mix} stacked />
                ))}
                {recentlyPlayed.slice(0, 12).map((item, index) => (
                  <PopularItemCard
                    key={`${item.type}-${item.item.id}`}
                    item={item}
                    index={index}
                  />
                ))}
              </ScrollableRow>
            )}

            {discovery.releases.length > 0 && (
              <PopularTracksSection
                title="Releases"
                subtitle="Recent releases from artists you listen to"
                items={discovery.releases}
              />
            )}
            {discovery.niche.length > 0 && (
              <PopularTracksSection
                title="Niche"
                subtitle="Deeper cuts from your artists and related artists"
                items={discovery.niche}
              />
            )}

            {popularAlbums.length > 0 && (
              <PopularTracksSection
                title={t("home.popularAlbums")}
                icon={<AlbumFill className="w-6 h-6 text-emerald-400" />}
                items={popularAlbums}
                headingMarginTop={hasMixesSlot ? "mt-[22px]" : "mt-0"}
              />
            )}

            {listeningNow.length > 0 && (
              <ListeningNowSection
                title={t("home.whatEveryonesOn")}
                icon={<FireFill className="w-6 h-6 text-amber-500" />}
                tracks={listeningNow}
                headingMarginTop={
                  hasMixesSlot || popularAlbums.length > 0
                    ? "mt-[22px]"
                    : "mt-0"
                }
              />
            )}

            {popularTracksAllTime && popularTracksAllTime.length > 0 && (
              <PopularTracksSection
                title={t("home.mostListened")}
                icon={<TrophyFill className="w-6 h-6 text-yellow-500" />}
                items={popularTracksAllTime}
                headingMarginTop="mt-[22px]"
              />
            )}

            {mostSaved.length > 0 && (
              <PopularTracksSection
                title={t("home.mostSaved")}
                icon={<BookmarkFill className="w-6 h-6 text-rose-400" />}
                items={mostSaved}
                headingMarginTop="mt-[22px]"
              />
            )}
            <HomeCharts
              tracks={popularTracksAllTime}
              albums={popularAlbums}
              saved={mostSaved}
            />
          </div>
        )}

        {!skeletonExited && (
          <div
            className={`col-start-1 row-start-1 w-full z-10 transition-opacity duration-300 ease-out ${
              isReady
                ? "opacity-0 pointer-events-none"
                : "opacity-100 pointer-events-auto"
            }`}
            onTransitionEnd={() => setSkeletonExited(true)}
          >
            <HomePageSkeleton />
          </div>
        )}
      </div>
    </div>
  );
}
