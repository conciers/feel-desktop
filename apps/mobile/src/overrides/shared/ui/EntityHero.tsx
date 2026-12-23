import { cn } from "@/shared/lib";
import type { EntityHeroProps } from "@/shared/ui/EntityHero";

export type { EntityHeroProps };

export const HERO_TITLE_CLASS =
  "font-roboto-flex-heading m-0 text-[29px] leading-[1.14] text-text-primary line-clamp-3 text-balance";

export const HERO_SUBTITLE_CLASS =
  "m-0 text-[16px] font-[400] leading-[1.35] text-text-secondary line-clamp-3";

export const HERO_GLASS_CLASS = "bg-text-primary/[0.08]";

export const HERO_CHIP_CLASS =
  "inline-flex h-[30px] items-center gap-[7px] whitespace-nowrap rounded-full px-[13px] text-[12.5px] font-[450] text-text-primary select-none bg-text-primary/[0.08]";

export const HERO_BUTTON_CLASS =
  "!h-[46px] !min-w-[46px] !rounded-full !border-0 !text-[15px] flex items-center justify-center gap-[8px] shrink-0 !transition-transform active:!scale-95";

export const HERO_GLASS_BUTTON_CLASS =
  "!border-transparent !bg-text-primary/[0.09]";

/** the desktop hero turned upright: the cover leads, everything else is centred below */
export function EntityHero({
  cover,
  coverClassName,
  title,
  subtitle,
  meta,
  actions,
  trailingActions,
}: EntityHeroProps) {
  const round = coverClassName?.includes("rounded-full");
  return (
    <section className="feel-hero flex w-full min-w-0 flex-col items-center text-center">
      <div
        className={cn(
          "feel-hero-cover relative flex aspect-square w-[min(60vw,280px)] items-center justify-center overflow-hidden bg-border-alpha-14",
          round ? "rounded-full" : "rounded-[22px]",
        )}
      >
        {cover}
      </div>
      <div className="feel-hero-title mt-[24px] w-full min-w-0 px-[8px]">
        {title}
      </div>
      {subtitle && (
        <div className="feel-hero-title mt-[7px] w-full min-w-0 px-[8px]">
          {subtitle}
        </div>
      )}
      {meta && <div className="feel-hero-title mt-[14px]">{meta}</div>}
      {actions && (
        <div className="mt-[20px] flex flex-wrap items-center justify-center gap-[9px]">
          {actions}
        </div>
      )}
      {trailingActions && (
        <div className="feel-hero-tools mt-[14px] flex w-full flex-wrap items-center gap-[9px]">
          {trailingActions}
        </div>
      )}
    </section>
  );
}

export default EntityHero;
