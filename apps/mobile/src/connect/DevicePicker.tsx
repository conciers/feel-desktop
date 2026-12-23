import { motion } from "framer-motion";
import { CellphoneFill, ComputerFill } from "@mingcute/react";
import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { useUiLabel } from "@/languages/UiText";
import { cn } from "@/shared/lib";
import { tapFeedback } from "~/native/haptics";
import { Sheet } from "~/ui/Sheet";
import {
  chooseDevice,
  isPhone,
  openDevicePicker,
  useConnectStore,
} from "./connectStore";
import { parseRemoteState } from "./remotePlayer";
import { PlayingBars } from "./PlayingBars";
import { moveMusic } from "./moveMusic";
import type { ConnectDevice } from "./types";

function DeviceRow({
  name,
  detail,
  phone,
  playing,
  selected,
  dimmed,
  onSelect,
  onMove,
}: {
  name: string;
  detail: string;
  phone: boolean;
  playing: boolean;
  selected: boolean;
  dimmed?: boolean;
  onSelect: () => void;
  onMove?: () => void;
}) {
  const uiLabel = useUiLabel();
  const Icon = phone ? CellphoneFill : ComputerFill;
  return (
    <div className="relative flex items-center gap-[4px]">
      {selected && (
        <motion.span
          layoutId="device-lens"
          className="feel-lens absolute inset-0 rounded-[20px]"
          transition={{ type: "spring", stiffness: 360, damping: 30 }}
        />
      )}
      <button
        type="button"
        disabled={dimmed}
        aria-pressed={selected}
        onClick={() => {
          tapFeedback();
          onSelect();
        }}
        className="relative flex min-w-0 flex-1 items-center gap-[14px] border-0 bg-transparent px-[14px] py-[13px] text-left disabled:opacity-40"
      >
        <span
          className={cn(
            "relative grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[14px]",
            selected
              ? "bg-text-primary text-bg-primary"
              : "bg-text-primary/[0.07] text-text-secondary",
          )}
        >
          <Icon size={23} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-[600] text-text-primary">
            {name}
          </span>
          <span className="flex items-center gap-[7px] text-[13px] text-text-secondary">
            {playing && <PlayingBars />}
            <span className="truncate">{detail}</span>
          </span>
        </span>
      </button>
      {onMove && (
        <button
          type="button"
          onClick={() => {
            tapFeedback();
            onMove();
          }}
          className="relative mr-[12px] h-[38px] shrink-0 rounded-full border-0 bg-text-primary/[0.1] px-[14px] text-[13px] font-[600] text-text-primary active:scale-95"
        >
          {uiLabel("Move here")}
        </button>
      )}
    </div>
  );
}

const describe = (device: ConnectDevice, idle: string, closed: string) => {
  if (device.online === false) return closed;
  const { track } = parseRemoteState(device.state, 0);
  return track ? `${track.title} · ${track.artists}` : idle;
};

export function DevicePicker() {
  const uiLabel = useUiLabel();
  const { pickerOpen, devices, target, loaded } = useConnectStore();
  const localTrack = usePlayerStore((state) => state.currentTrack);
  const localPlaying = usePlayerStore((state) => state.status === "playing");
  const close = () => openDevicePicker(false);

  const playingElsewhere = devices.find(
    (device) => device.online !== false && device.state.track,
  );

  return (
    <Sheet
      open={pickerOpen}
      onClose={close}
      zIndex={320}
      label={uiLabel("Choose where to play")}
    >
      <div className="px-[14px]">
        <h2 className="m-0 px-[10px] pb-[4px] text-[21px] font-[650] tracking-tight">
          {uiLabel("Choose where to play")}
        </h2>
        <p className="m-0 px-[10px] pb-[14px] text-[13.5px] leading-snug text-text-secondary">
          {uiLabel("Everything you tap in Feel happens on the device you pick.")}
        </p>
        <DeviceRow
          phone
          name={uiLabel("This phone")}
          detail={
            localTrack
              ? `${localTrack.title} · ${localTrack.artists}`
              : uiLabel("Ready to play")
          }
          playing={localPlaying}
          selected={!target}
          onSelect={() => {
            chooseDevice("phone");
            close();
          }}
          onMove={
            target && playingElsewhere
              ? () => {
                  void moveMusic("phone");
                  close();
                }
              : undefined
          }
        />
        {devices.map((device) => (
          <DeviceRow
            key={device.id}
            phone={isPhone(device)}
            name={device.name}
            detail={describe(
              device,
              uiLabel("Feel is open"),
              uiLabel("Feel is closed"),
            )}
            playing={
              device.online !== false && device.state.status === "playing"
            }
            selected={target?.id === device.id}
            dimmed={device.online === false}
            onSelect={() => {
              chooseDevice(device.id);
              close();
            }}
            onMove={
              device.online !== false && localTrack && target?.id !== device.id
                ? () => {
                    void moveMusic(device.id);
                    close();
                  }
                : undefined
            }
          />
        ))}
        {loaded && devices.length === 0 && (
          <p className="mx-[10px] mb-[6px] mt-[14px] rounded-[18px] bg-text-primary/[0.05] p-[16px] text-[14px] leading-relaxed text-text-secondary">
            {uiLabel(
              "Open Feel on your computer with the same account and it shows up here by itself.",
            )}
          </p>
        )}
      </div>
    </Sheet>
  );
}
