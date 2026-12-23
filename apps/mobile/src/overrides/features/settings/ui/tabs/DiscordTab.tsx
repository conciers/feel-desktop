import { DiscordFill } from "@mingcute/react";
import { DiscordLinkCard } from "@/features/settings/ui/tabs/DiscordLinkCard";
import { useUiLabel } from "@/languages/UiText";
import { isPhone, useConnectStore } from "~/connect/connectStore";

/** discord only takes a music status from the app on a computer, so the computer sends it */
export function DiscordTab(_props: { searchQuery?: string }) {
  const uiLabel = useUiLabel();
  const computer = useConnectStore((state) =>
    state.devices.find((device) => device.online && !isPhone(device)),
  );
  return (
    <div className="flex flex-col gap-[14px]">
      <DiscordLinkCard />
      <div className="feel-lens flex items-start gap-[14px] rounded-[20px] p-[16px]">
        <DiscordFill size={26} className="mt-[2px] shrink-0 text-[#8d99ff]" />
        <p className="m-0 text-[14px] leading-[1.5] text-text-secondary">
          {computer
            ? `${uiLabel("Your Discord status is sent by")} ${computer.name}.`
            : uiLabel(
                "Your Discord status is sent by Feel on your computer. Open Feel there and play something from here to show it.",
              )}
        </p>
      </div>
    </div>
  );
}
