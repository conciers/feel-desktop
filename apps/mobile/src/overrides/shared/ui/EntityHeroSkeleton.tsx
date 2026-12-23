import type { EntityHeroSkeletonProps } from "@/shared/ui/EntityHeroSkeleton";
import { HERO_SUBTITLE_CLASS, HERO_TITLE_CLASS } from "./EntityHero";

export type { EntityHeroSkeletonProps };

export function EntityHeroSkeleton({
  cover,
  title,
  subtitle,
}: EntityHeroSkeletonProps = {}) {
  return (
    <div className="flex w-full flex-col items-center text-center">
      <div className="feel-hero-cover relative aspect-square w-[min(60vw,280px)] overflow-hidden rounded-[22px] bg-border-alpha-14">
        {cover ?? <div className="skeleton-shimmer h-full w-full" />}
      </div>
      {title ? (
        <h1 className={`${HERO_TITLE_CLASS} mt-[24px] px-[8px]`}>{title}</h1>
      ) : (
        <div className="skeleton-shimmer mt-[24px] h-[32px] w-[56%] rounded-[10px]" />
      )}
      {title && subtitle ? (
        <p className={`${HERO_SUBTITLE_CLASS} mt-[7px]`}>{subtitle}</p>
      ) : (
        <div className="skeleton-shimmer mt-[9px] h-[19px] w-[32%] rounded-[8px]" />
      )}
      <div className="skeleton-shimmer mt-[14px] h-[30px] w-[170px] rounded-full" />
      <div className="mt-[20px] flex gap-[9px]">
        <div className="skeleton-shimmer h-[46px] w-[128px] rounded-full" />
        <div className="skeleton-shimmer h-[46px] w-[52px] rounded-full" />
        <div className="skeleton-shimmer h-[46px] w-[52px] rounded-full" />
      </div>
    </div>
  );
}

export default EntityHeroSkeleton;
