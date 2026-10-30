import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { buildGraph, setEqStage } from "./pitchShifter";
import { EQ_PRESETS } from "./equalizer";

// Optional real PCM renderer for release checks; not a runtime dependency.
const renderer = process.env.FEEL_OFFLINE_AUDIO_MODULE;
const audioIt = renderer ? it : it.skip;
const require = createRequire(import.meta.url);
async function render(frequency: number, amplitude: number, mode: "off" | "feel" | "reference"): Promise<Float32Array> {
  const { OfflineAudioContext } = require(renderer!);
  const ctx = new OfflineAudioContext(1, 48000, 48000);
  const source = ctx.createBufferSource();
  const buffer = ctx.createBuffer(1, 48000, 48000);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = amplitude * Math.sin(2 * Math.PI * frequency * i / 48000);
  source.buffer = buffer;
  if (mode === "reference") {
    // Reference project's published default filter and sample clamp.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowshelf"; filter.frequency.value = 230;
    filter.detune.value = 650; filter.gain.value = 18;
    const clip = ctx.createWaveShaper(); clip.curve = new Float32Array([-1, 1]);
    source.connect(filter); filter.connect(clip); clip.connect(ctx.destination);
  } else {
    const graph = buildGraph(ctx, source);
    const gains = EQ_PRESETS.find((p) => p.id === "bass_boost")!.gains;
    setEqStage(graph, mode === "feel", mode === "feel" ? gains : gains.map(() => 0), 0);
  }
  source.start();
  return (await ctx.startRendering()).getChannelData(0).slice(24000);
}
function rms(data: Float32Array) { return Math.sqrt(data.reduce((sum, x) => sum + x*x, 0) / data.length); }
describe("Bass Boost rendered signal", () => {
  audioIt("adds about 18 dB at 60 Hz without turning down 4 kHz", async () => {
    const lowOff = await render(60, .05, "off"), lowOn = await render(60, .05, "feel");
    const highOff = await render(4000, .05, "off"), highOn = await render(4000, .05, "feel");
    const lowDb = 20 * Math.log10(rms(lowOn) / rms(lowOff));
    const highDb = 20 * Math.log10(rms(highOn) / rms(highOff));
    expect(lowDb).toBeGreaterThan(17); expect(lowDb).toBeLessThan(19);
    expect(Math.abs(highDb)).toBeLessThan(.1);
  });
  audioIt("matches the reference filter and clamp on a loud bass tone", async () => {
    const actual = await render(60, .8, "feel"), reference = await render(60, .8, "reference");
    expect(Math.max(...actual.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(rms(actual)).toBeGreaterThan(.85);
    expect(Math.max(...actual.map((x, i) => Math.abs(x - reference[i])))).toBeLessThan(.0001);
  });
});

