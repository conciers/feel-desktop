import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { OverlayLyricsView } from "../../apps/desktop/renderer/features/overlay/ui/OverlayLyricsView";

// This is an isolated test window: no user media, account, or desktop input.
const lines = [
  { timeMs: 100, durationMs: 5900, text: "Hellooooo world", words: [
    { text: "Hellooooo ", timeMs: 100, endMs: 5000 }, { text: "world", timeMs: 5000, endMs: 6000 },
  ] },
  { timeMs: 6000, durationMs: 4000, text: "Next line", words: [
    { text: "Next ", timeMs: 6000, endMs: 8000 }, { text: "line", timeMs: 8000, endMs: 10000 },
  ] },
];
const bridge = (window as any).lyricsCheck;
let update: (ms: number, playing: boolean, rate?: number) => void;
function Fixture() {
  const [clock, setClock] = useState({ ms: 100, playing: true, rate: 1 });
  update = (ms, playing, rate = 1) => flushSync(() => setClock({ ms, playing, rate }));
  return <div style={{ position: "relative", width: 360, height: 280, background: "#18181c", color: "white" }}>
    <OverlayLyricsView lines={lines} positionMs={clock.ms} playing={clock.playing} playbackRate={clock.rate} />
  </div>;
}
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function sample(ms: number, playing: boolean, rate = 1) {
  update(ms, playing, rate);
  await wait(100);
  const element = document.querySelector("braccato-lyrics") as any;
  const current = element.querySelector('[data-stage-role="current"]');
  const word = current?.querySelector('.blyrics--word:not(.blyrics-word-highlight)');
  const highlight = current?.querySelector('.blyrics-word-highlight');
  const style = highlight ? getComputedStyle(highlight) : null;
  return { ms, rate: element.tickOptions.playbackRate, time: element.currentTime, playing: element.playing, layout: element.layout,
    text: current?.textContent || "", wordState: word?.getAttribute("data-word-state"),
    mask: highlight ? Array.from(highlight.querySelectorAll(".blyrics--letter")).map((letter) => getComputedStyle(letter as Element).maskPosition).join("|") || style?.maskPosition : undefined, animations: highlight?.getAnimations().map((a: Animation) => ({ time: a.currentTime, state: a.playState })) || [] };
}
async function run() {
  flushSync(() => createRoot(document.getElementById("root")!).render(<Fixture />));
  await wait(300);
  const samples = [];
  // Advance continuously, checking intermediate positions of the same held word.
  for (let ms = 100; ms <= 5200; ms += 50) {
    update(ms, true);
    await wait(16);
    if ([100, 1600, 3100, 4600, 5100].includes(ms)) samples.push(await sample(ms, true));
  }
  const next = await sample(7000, true);
  const paused = await sample(7300, false);
  await wait(300);
  const pausedAgain = await sample(7300, false);
  const seek = await sample(2000, false);
  const resumed = await sample(2500, true);
  const sped = await sample(3500, true, 1.5);
  (window as any).checkReport = { samples, next, paused, pausedAgain, seek, resumed, sped };
  const assert = (value: unknown, message: string) => { if (!value) throw new Error(message); };
  assert(samples.every(s => s.layout === "stage" && s.text.includes("Hellooooo")), "Held line must stay visible");
  assert(next.text.includes("Next"), "Clock must advance to next line");
  assert(paused.time === pausedAgain.time && !pausedAgain.playing, "Pause must freeze the clock");
  assert(seek.text.includes("Hellooooo") && seek.time === 2, "Seeking back must restore the earlier line");
  assert(sped.rate === 1.5, "Playback rate must reach the karaoke renderer");
  assert(resumed.playing && resumed.time === 2.5, "Resume must restart the animation clock");
  assert(samples[1].wordState !== "sung", "Held word must not finish at the start of the line");
  const masks = new Set(samples.slice(0, 4).map(s => s.mask));
  assert(masks.size > 1, "Held word reveal must progress across intermediate frames");
  await bridge.done({ passed: true, samples, next, paused, pausedAgain, seek, resumed, sped });
}
run().catch((error) => bridge.done({ ...(window as any).checkReport, passed: false, error: String(error), stack: error.stack }));
