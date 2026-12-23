import { useState, type ComponentType } from "react";
import {
  CellphoneLine,
  ComputerFill,
  Playlist2Line,
  SubtitleFill,
  SubtitleLine,
} from "@mingcute/react";
import { Tuning2 } from "@solar-icons/react";
import { isEqActive } from "@/features/player/engine/equalizer";
import { usePlayerState } from "@/features/player/hooks/usePlayerState";
import { EqualizerPicker } from "@/features/player/ui/EqualizerPicker";
import { SpeedPitchPicker } from "@/features/player/ui/SpeedPitchPicker";
import RightDrawer from "@/features/navigation/ui/RightDrawer";
import { useTranslation } from "@/languages";
import { useUiLabel } from "@/languages/UiText";
import { cn } from "@/shared/lib";
import { openDevicePicker, useConnectStore } from "~/connect/connectStore";
import { tapFeedback } from "~/native/haptics";
import { Sheet } from "~/ui/Sheet";

type Panel = "speed" | "eq" | "queue";

function Tool({
  label,
  active = false,
  onClick,
  Icon,
  text,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  Icon?: ComponentType<{ size?: number }>;
  text?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={() => {
        tapFeedback();
        onClick();
      }}
      className={cn(
        "grid h-[44px] w-[52px] place-items-center rounded-[16px] border-0 p-0 transition-[background-color,color,transform] duration-200 active:scale-90",
        active ? "bg-white/[0.16] text-white" : "bg-transparent text-white/65",
      )}
    >
      {Icon ? (
        <Icon size={22} />
      ) : (
        <span className="font-montserrat text-[14px] font-[700] tabular-nums tracking-tight">
          {text}
        </span>
      )}
    </button>
  );
}

export function PlayerTools({
  lyricsOpen,
  onLyricsToggle,
}: {
  lyricsOpen: boolean;
  onLyricsToggle: () => void;
}) {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const player = usePlayerState();
  const target = useConnectStore((state) => state.target);
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const rate = player.playbackRate ?? 1;

  return (
    <div className="flex items-center justify-between">
      <Tool
        label={uiLabel("Lyrics")}
        active={lyricsOpen}
        onClick={onLyricsToggle}
        Icon={lyricsOpen ? SubtitleFill : SubtitleLine}
      />
      <Tool
        label={uiLabel("Speed and pitch")}
        active={rate !== 1 || player.pitchSemitones !== 0}
        onClick={() => setPanel("speed")}
        text={`${Number(rate.toFixed(2))}×`}
      />
      <Tool
        label={uiLabel("Equalizer")}
        active={isEqActive(player.isEqEnabled, player.eqGains)}
        onClick={() => setPanel("eq")}
        Icon={Tuning2}
      />
      <Tool
        label={uiLabel("Choose where to play")}
        active={Boolean(target)}
        onClick={() => openDevicePicker(true)}
        Icon={target ? ComputerFill : CellphoneLine}
      />
      <Tool
        label={t("player.queue")}
        onClick={() => setPanel("queue")}
        Icon={Playlist2Line}
      />

      <Sheet open={panel === "speed"} onClose={close} dark>
        <div className="feel-picker px-[16px] pb-[8px]">
          <SpeedPitchPicker className="!w-full" />
        </div>
      </Sheet>
      <Sheet open={panel === "eq"} onClose={close} dark>
        <div className="feel-picker px-[16px] pb-[8px]">
          <EqualizerPicker className="!w-full" />
        </div>
      </Sheet>
      <Sheet open={panel === "queue"} onClose={close} tall dark>
        <div className="feel-queue min-h-0 flex-1">
          <RightDrawer />
        </div>
      </Sheet>
    </div>
  );
}
