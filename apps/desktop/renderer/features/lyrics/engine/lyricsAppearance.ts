export const TEXT_STYLES = [
  "Default",
  "Blur",
  "Cinematic",
  "Shift",
  "Normal",
  "Scale",
] as const;
export const LYRIC_ANIMATIONS = [
  "Default",
  "Fade",
  "Blur",
  "3D Flip",
  "Bounce",
  "Wave",
  "Float",
  "Drift",
  "Zoom",
] as const;
export function cycleChoice(options: readonly string[], value: string) {
  return options[(Math.max(0, options.indexOf(value)) + 1) % options.length];
}
export function buildLyricsAppearance(
  size: number,
  style: string,
  animation: string,
  blur = 4,
) {
  const inactive =
    style === "Normal"
      ? 1
      : style === "Cinematic"
        ? 0.22
        : style === "Shift"
          ? 0.3
          : 0.45;
  const filter =
    style === "Blur"
      ? `blur(${blur || 4}px)`
      : style === "Cinematic"
        ? "blur(2px)"
        : "blur(0px)";
  const transform =
    style === "Scale"
      ? "scale(.92)"
      : style === "Shift"
        ? "translateX(-14px)"
        : style === "Cinematic"
          ? "scale(.96)"
          : "none";
  const effects: Record<string, string> = {
    Fade: "feel-line-fade .42s ease-out both",
    Blur: "feel-line-blur .42s ease-out both",
    "3D Flip": "feel-line-flip .48s cubic-bezier(.2,.8,.2,1) both",
    Bounce: "feel-line-bounce .55s ease-out both",
    Wave: "feel-line-wave 1.8s ease-in-out infinite",
    Float: "feel-line-float 2.8s ease-in-out infinite",
    Drift: "feel-line-drift 3s ease-in-out infinite",
    Zoom: "feel-line-zoom .4s ease-out both",
  };
  return `.blyrics-container{--blyrics-font-size:${size}px;perspective:1000px}
 .blyrics-container>div,.feel-plain-line{transition:filter .3s ease,opacity .3s ease,transform .3s ease!important;filter:${filter};opacity:${inactive};transform:${transform}!important;transform-origin:left center;backface-visibility:hidden}
 .blyrics-container>div.blyrics--active,.blyrics-container>div:has(.blyrics--active),.feel-plain-line[data-active="true"]{filter:blur(0px);opacity:1;transform:none!important;animation:${effects[animation] || "none"};animation-play-state:${["Wave", "Float", "Drift"].includes(animation) ? "var(--feel-dots-play-state,paused)" : "running"}}
 @keyframes feel-line-fade{from{opacity:.1}to{opacity:1}}
 @keyframes feel-line-blur{from{filter:blur(9px)}to{filter:blur(0px)}}
 @keyframes feel-line-flip{from{rotate:x -65deg;opacity:.2}to{rotate:x 0deg;opacity:1}}
 @keyframes feel-line-bounce{0%{translate:0 18px}50%{translate:0 -6px}75%{translate:0 3px}100%{translate:0 0}}
 @keyframes feel-line-wave{0%,100%{translate:0 0;rotate:0deg}50%{translate:0 -3px;rotate:.3deg}}
 @keyframes feel-line-float{0%,100%{translate:0 0}50%{translate:0 -6px}}
 @keyframes feel-line-drift{0%,100%{translate:0 0}50%{translate:5px 0}}
 @keyframes feel-line-zoom{from{scale:.9;opacity:.25}to{scale:1;opacity:1}}
 @media(prefers-reduced-motion:reduce){.blyrics-container>div{animation:none!important;transition:none!important}}
 `;
}
