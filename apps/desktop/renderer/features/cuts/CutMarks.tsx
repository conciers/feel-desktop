import { useCuts, usePlaying } from "./useCuts";
import "./cuts.css";

/** the gaps on a progress bar, drawn on the bar of the song that plays */
export function CutMarks() {
  const id = usePlaying((state) => state.currentTrack?.id);
  const durationMs = usePlaying((state) => state.durationMs);
  const cuts = useCuts(id);
  if (!cuts.length || durationMs <= 0) return null;
  return (
    <span className="feel-cut-marks" aria-hidden="true">
      {cuts.map(([from, to]) => (
        <i
          key={from}
          style={{
            left: `${(from / durationMs) * 100}%`,
            width: `${((Math.min(to, durationMs) - from) / durationMs) * 100}%`,
          }}
        />
      ))}
    </span>
  );
}
