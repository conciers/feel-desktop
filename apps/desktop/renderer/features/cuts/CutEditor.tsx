import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { formatPlaybackTime } from "@/features/player/ui/TimelineSlider";
import { useUiLabel } from "@/languages/UiText";
import {
  LEAST_LEFT_MS,
  SHORTEST_CUT_MS,
  isTrying,
  playedMs,
  setCuts,
  subscribeCuts,
  tidyCuts,
  tryCut,
  type Cut,
} from "./cutStore";
import { useCuts, usePlaying } from "./useCuts";
import "./cuts.css";

const FIRST_LENGTH_MS = 10_000;
/** how much is heard before the part that is left out */
const LEAD_MS = 3_000;
const STEP_MS = 100;
const BIG_STEP_MS = 1_000;
const DRAG_PX = 4;
const HOLD_MS = 350;
const REPEAT_MS = 60;

type Side = "from" | "to";
type Grip = Side | "both" | "new";

const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

/** 1:07.4 */
export function cutTime(ms: number): string {
  const tenths = Math.max(0, Math.round(ms / 100));
  const seconds = Math.floor(tenths / 10);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}.${tenths % 10}`;
}

/** moves one side or all of a part, it stays inside of the song */
export function movePart(
  [from, to]: Cut,
  grip: Grip,
  by: number,
  durationMs: number,
): Cut {
  if (grip === "from") return [clamp(from + by, 0, to - SHORTEST_CUT_MS), to];
  if (grip === "to")
    return [from, clamp(to + by, from + SHORTEST_CUT_MS, durationMs)];
  const step = clamp(by, -from, durationMs - to);
  return [from + step, to + step];
}

interface Point {
  clientX: number;
  clientY: number;
}
/** where on the bar a pointer is, 0 to 1 */
export type Along = (bar: Element, point: Point) => number;

export const alongBar: Along = (bar, { clientX }) => {
  const { left, width } = bar.getBoundingClientRect();
  return width ? (clientX - left) / width : 0;
};

const same = (a: Cut, b: Cut) => a[0] === b[0] && a[1] === b[1];

export const Scissors = ({ size = 18 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="6" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M8.1 8.1 20 20M14.8 9.2 20 4M8.1 15.9 12 12" />
  </svg>
);

/** goes on for as long as it is pressed */
function Repeat({
  label,
  onStep,
  children,
}: {
  label: string;
  onStep: (big: boolean) => void;
  children: ReactNode;
}) {
  const latest = useRef(onStep);
  latest.current = onStep;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const again = () => {
          latest.current(false);
          timer.current = setTimeout(again, REPEAT_MS);
        };
        latest.current(event.shiftKey);
        timer.current = setTimeout(again, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // enter and space, a pointer has been answered already
      onClick={(event) => event.detail === 0 && onStep(event.shiftKey)}
    >
      {children}
    </button>
  );
}

/** the time of the side that was moved last, right above it */
function Edge({
  title,
  at,
  durationMs,
  onStep,
}: {
  title: string;
  at: number;
  durationMs: number;
  onStep: (by: number) => void;
}) {
  const uiLabel = useUiLabel();
  const step = (sign: 1 | -1) => (big: boolean) =>
    onStep(sign * (big ? BIG_STEP_MS : STEP_MS));
  return (
    <div
      className="feel-cut-edge"
      role="group"
      aria-label={title}
      style={{ "--at": `${(at / durationMs) * 100}%` } as CSSProperties}
    >
      <Repeat label={`${title}: ${uiLabel("earlier")}`} onStep={step(-1)}>
        −
      </Repeat>
      <output>{cutTime(at)}</output>
      <Repeat label={`${title}: ${uiLabel("later")}`} onStep={step(1)}>
        +
      </Repeat>
    </div>
  );
}

const Position = () => (
  <span>{usePlaying((state) => formatPlaybackTime(state.positionMs))}</span>
);

function PlayHead({ durationMs }: { durationMs: number }) {
  const at = usePlaying((state) => state.positionMs);
  return (
    <b
      className="feel-cut-head"
      style={{ left: `${clamp(at / durationMs, 0, 1) * 100}%` }}
    />
  );
}

/**
 * The song's own bar while parts are taken out of it, or put back: two handles
 * on the bar, and what can be done with the part in the middle below it.
 */
export function CutEditor({
  id,
  durationMs,
  canListen = true,
  along = alongBar,
  onDone,
}: {
  id: string;
  durationMs: number;
  /** only this device can leave a part out before it is cut */
  canListen?: boolean;
  /** for a screen whose picture is turned */
  along?: Along;
  onDone: () => void;
}) {
  const uiLabel = useUiLabel();
  const cuts = useCuts(id);
  const [part, setPart] = useState<Cut>(() => {
    const { positionMs } = playerEngine.getSnapshot();
    const from = clamp(positionMs, 0, durationMs - 1_000);
    return [from, Math.min(durationMs, from + FIRST_LENGTH_MS)];
  });
  /** the cut that is being changed, null while a new part is picked */
  const [open, setOpen] = useState<Cut | null>(null);
  const [side, setSide] = useState<Side>("from");
  const [trying, setTrying] = useState(false);
  const [problem, setProblem] = useState("");
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointer: number;
    grip: Grip;
    x: number;
    y: number;
    at: number;
    part: Cut;
    moved: boolean;
  } | null>(null);
  const latest = useRef(part);

  useEffect(() => subscribeCuts(() => setTrying(isTrying(id))), [id]);
  useEffect(() => () => tryCut(id, null), [id]);

  const show = (next: Cut) => {
    latest.current = next;
    setPart(next);
    setProblem("");
    tryCut(id, null);
  };
  const store = (next: Cut[]): boolean => {
    if (playedMs(tidyCuts(next, durationMs), durationMs) < LEAST_LEFT_MS) {
      setProblem(uiLabel("A bit of the song has to stay."));
      return false;
    }
    setCuts(id, next, durationMs);
    return true;
  };
  /** a cut that is open follows, joined with what it runs into */
  const settle = (next: Cut) => {
    if (!open) return;
    const all = [...cuts.filter((cut) => !same(cut, open)), next];
    if (!store(all)) return show(open);
    const now = tidyCuts(all, durationMs).find(
      ([from, to]) => next[0] < to && next[1] > from,
    );
    if (now) pick(now);
  };
  const pick = (cut: Cut) => {
    setOpen(cut);
    show(cut);
  };

  const change = (grip: Grip, by: number) => {
    const next = movePart(latest.current, grip, by, durationMs);
    show(next);
    settle(next);
  };
  const timeAt = (point: Point) =>
    clamp(along(bar.current!, point), 0, 1) * durationMs;
  const onDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || drag.current) return;
    const { grip = "new" } =
      (
        (event.target as HTMLElement).closest(
          "[data-grip]",
        ) as HTMLElement | null
      )?.dataset ?? {};
    event.preventDefault();
    event.stopPropagation();
    bar.current!.setPointerCapture?.(event.pointerId);
    if (grip === "from" || grip === "to") setSide(grip);
    drag.current = {
      pointer: event.pointerId,
      grip: grip as Grip,
      x: event.clientX,
      y: event.clientY,
      at: timeAt(event),
      part: latest.current,
      moved: false,
    };
  };
  const onMove = (event: PointerEvent) => {
    const from = drag.current;
    if (!from || from.pointer !== event.pointerId) return;
    const px = Math.hypot(event.clientX - from.x, event.clientY - from.y);
    if (!from.moved && px < DRAG_PX) return;
    const at = timeAt(event);
    from.moved = true;
    if (from.grip === "new") {
      setOpen(null);
      setSide(at < from.at ? "from" : "to");
      const start = clamp(
        Math.min(from.at, at),
        0,
        durationMs - SHORTEST_CUT_MS,
      );
      show([start, Math.max(start + SHORTEST_CUT_MS, from.at, at)]);
    } else {
      show(movePart(from.part, from.grip, at - from.at, durationMs));
    }
  };
  const onUp = (event: PointerEvent) => {
    const from = drag.current;
    if (!from || from.pointer !== event.pointerId) return;
    drag.current = null;
    if (from.moved) {
      if (from.grip !== "new") settle(latest.current);
      return;
    }
    const { at } = from;
    const cut = cuts.find(([start, end]) => at >= start && at <= end);
    if (cut) return pick(cut);
    playerEngine.seek(at);
    if (open) {
      setOpen(null);
      show([at, Math.min(durationMs, at + FIRST_LENGTH_MS)]);
    }
  };
  const onKey = (grip: Grip) => (event: KeyboardEvent) => {
    const sign = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!sign) return;
    event.preventDefault();
    event.stopPropagation();
    if (grip !== "both" && grip !== "new") setSide(grip);
    change(grip, sign * (event.shiftKey ? BIG_STEP_MS : STEP_MS));
  };

  const cutOut = () => {
    if (!store([...cuts, part])) return;
    tryCut(id, null);
    const now = tidyCuts([...cuts, part], durationMs).find(
      ([from, to]) => part[0] < to && part[1] > from,
    );
    if (now) pick(now);
  };
  const putBack = () => {
    setCuts(
      id,
      cuts.filter((cut) => !same(cut, open!)),
      durationMs,
    );
    setOpen(null);
  };
  const listen = () => {
    tryCut(id, open ? null : part);
    playerEngine.seek(Math.max(0, part[0] - LEAD_MS), true);
  };

  const place = ([from, to]: Cut) => ({
    left: `${(from / durationMs) * 100}%`,
    width: `${((Math.min(to, durationMs) - from) / durationMs) * 100}%`,
  });
  const [from, to] = part;
  const names = { from: uiLabel("Cut from"), to: uiLabel("Cut to") };

  return (
    <div
      className="feel-cut"
      role="group"
      aria-label={uiLabel("Clip song")}
      // held buttons and handles are no wish for a menu
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <Edge
        title={names[side]}
        at={side === "from" ? from : to}
        durationMs={durationMs}
        onStep={(by) => change(side, by)}
      />

      <div
        ref={bar}
        className="feel-cut-bar"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="feel-cut-lane">
          {cuts.map((cut) => (
            <i key={cut[0]} className="feel-cut-gone" style={place(cut)} />
          ))}
        </div>
        <PlayHead durationMs={durationMs} />
        <div
          className="feel-cut-part"
          data-grip="both"
          data-cut={open ? "" : undefined}
          style={place(part)}
        >
          {(["from", "to"] as const).map((grip) => (
            <span
              key={grip}
              data-grip={grip}
              role="slider"
              tabIndex={0}
              aria-label={names[grip]}
              aria-valuemin={0}
              aria-valuemax={Math.round(durationMs)}
              aria-valuenow={Math.round(grip === "from" ? from : to)}
              aria-valuetext={cutTime(grip === "from" ? from : to)}
              onKeyDown={onKey(grip)}
            />
          ))}
        </div>
      </div>

      <div className="feel-cut-row">
        <Position />
        <div className="feel-cut-actions">
          {canListen && (
            <button type="button" aria-pressed={trying} onClick={listen}>
              {uiLabel("Listen")}
            </button>
          )}
          {open ? (
            <button type="button" className="feel-cut-main" onClick={putBack}>
              {uiLabel("Put back")}
            </button>
          ) : (
            <button type="button" className="feel-cut-main" onClick={cutOut}>
              <Scissors size={14} />
              {uiLabel("Cut out")}
            </button>
          )}
          <button type="button" onClick={onDone}>
            {uiLabel("Done")}
          </button>
        </div>
        <span>{formatPlaybackTime(durationMs)}</span>
      </div>

      <p className="feel-cut-problem" role="status">
        {problem}
      </p>
    </div>
  );
}
