import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  CellphoneFill,
  CellphoneLine,
  ComputerFill,
  ComputerLine,
} from "@mingcute/react";
import { useUiLabel } from "@/languages/UiText";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { isPhone, openDevicePicker, useConnectStore } from "./connectStore";
import { prepareMove, switchHere, switchTo } from "./moveMusic";
import type { ConnectDevice } from "./types";
import "./devices.css";

const WIDTH = 320;
const EDGE = 12;

function Row({
  icon,
  name,
  detail,
  playing,
  selected,
  disabled,
  onSelect,
}: {
  icon: "phone" | "computer";
  name: string;
  detail: string;
  playing: boolean;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  const Icon = icon === "phone" ? CellphoneFill : ComputerFill;
  return (
    <button
      type="button"
      className="feel-device"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="feel-device-icon">
        <Icon size={20} />
      </span>
      <span className="feel-device-text">
        <b>{name}</b>
        <small>{detail}</small>
      </span>
      {playing && (
        <span className="feel-device-bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  );
}

function songOf(device: ConnectDevice): string | null {
  const track = device.state.track;
  if (!track?.title) return null;
  const artists = (track.artists ?? [])
    .map((artist: { name?: string }) => artist.name)
    .filter(Boolean)
    .join(", ");
  return artists ? `${track.title} · ${artists}` : track.title;
}

function DeviceList({ close }: { close: () => void }) {
  const uiLabel = useUiLabel();
  const { devices, target, loaded } = useConnectStore();
  const track = usePlayerStore((state) => state.currentTrack);
  const playing = usePlayerStore((state) => state.status === "playing");
  useEffect(prepareMove, []);
  const pick = (move: Promise<void>) => {
    void move;
    close();
  };
  return (
    <>
      <strong>{uiLabel("Choose where to play")}</strong>
      <p>{uiLabel("Click a device and the music moves there.")}</p>
      <div className="feel-device-list">
        <Row
          icon="computer"
          name={uiLabel("This computer")}
          detail={
            track
              ? `${track.title} · ${track.artists}`
              : uiLabel("Ready to play")
          }
          playing={playing}
          selected={!target}
          onSelect={() => pick(switchHere())}
        />
        {devices.map((device) => {
          const closed = device.online === false;
          return (
            <Row
              key={device.id}
              icon={isPhone(device) ? "phone" : "computer"}
              name={device.name}
              detail={
                closed
                  ? uiLabel("Feel is closed")
                  : (songOf(device) ?? uiLabel("Ready to play"))
              }
              playing={!closed && device.state.status === "playing"}
              selected={target?.id === device.id}
              disabled={closed}
              onSelect={() => pick(switchTo(device.id))}
            />
          );
        })}
      </div>
      {loaded && !devices.some((device) => device.online !== false) && (
        <p className="feel-device-hint">
          {uiLabel(
            "Open Feel on your phone with the same account and it shows up here.",
          )}
        </p>
      )}
    </>
  );
}

/** shows where the music plays and opens the list to move it */
export function DeviceButton() {
  const uiLabel = useUiLabel();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const target = useConnectStore((state) => state.target);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ left: 0, bottom: 0, above: true });

  const toggle = (next: boolean) => {
    setOpen(next);
    openDevicePicker(next);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const settle = () => {
      const box = button.current?.getBoundingClientRect();
      if (!box) return;
      const middle = box.left + box.width / 2 - WIDTH / 2;
      const above = box.top > window.innerHeight / 2;
      setPlace({
        left: Math.max(
          EDGE,
          Math.min(window.innerWidth - WIDTH - EDGE, middle),
        ),
        bottom: above ? window.innerHeight - box.top + 14 : box.bottom + 14,
        above,
      });
    };
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const at = event.target as Node;
      if (panel.current?.contains(at) || button.current?.contains(at)) return;
      toggle(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // only the list closes, not the player around it
      event.stopPropagation();
      event.preventDefault();
      toggle(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", onKey, true);
      openDevicePicker(false);
    };
  }, [open]);

  const label = target
    ? `${uiLabel("Playing on")} ${target.name}`
    : uiLabel("Choose where to play");
  const Icon = target && isPhone(target) ? CellphoneLine : ComputerLine;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="feel-device-button prevent-seek"
        data-elsewhere={target ? true : undefined}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => toggle(!open)}
      >
        <Icon size={18} />
        {target && <span>{target.name}</span>}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panel}
              id={id}
              role="dialog"
              aria-label={uiLabel("Choose where to play")}
              className="feel-devices"
              style={{
                width: WIDTH,
                left: place.left,
                ...(place.above
                  ? { bottom: place.bottom }
                  : { top: place.bottom }),
              }}
              initial={{ opacity: 0, y: place.above ? 10 : -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: place.above ? 6 : -6, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            >
              <DeviceList close={() => toggle(false)} />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
