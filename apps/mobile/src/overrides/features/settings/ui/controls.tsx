import type { ComponentProps, ReactNode } from "react";
import { useUiLabel } from "@/languages/UiText";
import { SettingRow as Match } from "@/features/settings/ui/controls";

export { SettingBlock, SettingSection } from "@/features/settings/ui/controls";

// things a phone has no window, tray or folder for
const DESKTOP_ONLY = new Set(["Minimize to tray on close"]);

type RowProps = ComponentProps<typeof Match>;

/** the desktop row, but a control that doesn't fit next to its label drops below it */
export function SettingRow(props: RowProps) {
  const uiLabel = useUiLabel();
  const { title, titleKey, description, explained, searchQuery } = props;
  if (DESKTOP_ONLY.has(titleKey ?? title)) return null;
  // the desktop row owns the search rules: when it hides, so do we
  if (searchQuery?.trim() && Match({ ...props, control: null }) === null)
    return null;
  return (
    <div className="flex min-h-[54px] flex-wrap items-center gap-x-[14px] gap-y-[11px] rounded-[17px] bg-text-primary/[0.065] px-[16px] py-[12px]">
      {props.icon ? (
        <span className="flex shrink-0 text-text-primary">{props.icon}</span>
      ) : null}
      <div className="flex min-w-0 flex-[1_1_150px] flex-col gap-[3px]">
        <span className="text-[15px] font-[520] leading-snug text-text-primary">
          {uiLabel(title)}
        </span>
        {explained && description ? (
          <span className="text-[12.5px] leading-[1.42] text-text-tertiary">
            {uiLabel(description)}
          </span>
        ) : null}
      </div>
      {props.control ? (
        <div className="min-w-0 max-w-full shrink-0">{props.control}</div>
      ) : null}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      className={`flex w-full flex-wrap gap-[7px] ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`h-[38px] whitespace-nowrap rounded-[12px] border-0 px-[15px] text-[13.5px] font-[520] transition-[background-color,color,transform] duration-200 active:scale-95 ${
              selected
                ? "bg-text-primary text-bg-primary"
                : "bg-text-primary/[0.08] text-text-primary"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
