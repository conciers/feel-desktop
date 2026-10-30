import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  PitchShifterController,
  type AudioEffectsParams,
} from "./pitchShifter";
import { EQ_PRESETS } from "./equalizer";

type Target = FakeNode | FakeParam;

class FakeParam {
  value: number;
  owner: FakeNode;

  constructor(owner: FakeNode, value: number) {
    this.owner = owner;
    this.value = value;
  }

  setValueAtTime(value: number) {
    this.value = value;
    return this;
  }

  setTargetAtTime(value: number) {
    this.value = value;
    return this;
  }

  linearRampToValueAtTime(value: number) {
    this.value = value;
    return this;
  }

  cancelScheduledValues() {
    return this;
  }

  cancelAndHoldAtTime() {
    return this;
  }
}

class FakeNode {
  kind: string;
  ctx: FakeAudioContext;
  outputs = new Set<Target>();

  constructor(ctx: FakeAudioContext, kind: string) {
    this.ctx = ctx;
    this.kind = kind;
    ctx.nodes.push(this);
  }

  connect(target: Target) {
    this.outputs.add(target);
    return target;
  }

  disconnect(target?: Target) {
    if (target) this.outputs.delete(target);
    else this.outputs.clear();
  }
}

class FakeGain extends FakeNode {
  gain: FakeParam;
  constructor(ctx: FakeAudioContext) {
    super(ctx, "gain");
    this.gain = new FakeParam(this, 1);
  }
}

class FakeDelay extends FakeNode {
  delayTime: FakeParam;
  constructor(ctx: FakeAudioContext) {
    super(ctx, "delay");
    this.delayTime = new FakeParam(this, 0);
  }
}

class FakeBiquad extends FakeNode {
  type = "lowpass";
  frequency: FakeParam;
  Q: FakeParam;
  detune: FakeParam;
  gain: FakeParam;
  constructor(ctx: FakeAudioContext) {
    super(ctx, "biquad");
    this.frequency = new FakeParam(this, 350);
    this.Q = new FakeParam(this, 1);
    this.detune = new FakeParam(this, 0);
    this.gain = new FakeParam(this, 0);
  }
}

class FakeConvolver extends FakeNode {
  normalize = true;
  buffer: unknown = null;
  constructor(ctx: FakeAudioContext) {
    super(ctx, "convolver");
  }
}

class FakeBufferSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  started = false;
  stopped = false;
  constructor(ctx: FakeAudioContext) {
    super(ctx, "bufferSource");
  }
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  nodes: FakeNode[] = [];
  state: "running" | "suspended" | "closed" = "suspended";
  currentTime = 0;
  sampleRate = 8000;
  destination: FakeNode;

  constructor() {
    this.destination = new FakeNode(this, "destination");
    FakeAudioContext.instances.push(this);
  }

  resume() {
    this.state = "running";
    return Promise.resolve();
  }

  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }

  createChannelSplitter() {
    return new FakeNode(this, "splitter");
  }

  createGain() {
    return new FakeGain(this);
  }

  createDelay() {
    return new FakeDelay(this);
  }

  createDynamicsCompressor() {
    const node = new FakeNode(this, "compressor") as FakeNode & Record<string, any>;
    for (const key of ["threshold", "knee", "ratio", "attack", "release"]) node[key] = new FakeParam(node, 0);
    return node;
  }

  createBiquadFilter() {
    return new FakeBiquad(this);
  }

  createWaveShaper() {
    return Object.assign(new FakeNode(this, "waveshaper"), { curve: null });
  }

  createConvolver() {
    return new FakeConvolver(this);
  }

  createBufferSource() {
    return new FakeBufferSource(this);
  }

  createMediaElementSource(mediaElement: HTMLMediaElement) {
    const node = new FakeNode(this, "mediaSource");
    (node as any).mediaElement = mediaElement;
    return node;
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from(
      { length: channels },
      () => new Float32Array(length),
    );
    return {
      length,
      sampleRate,
      numberOfChannels: channels,
      getChannelData: (i: number) => data[i],
    };
  }
}

function reachesDestination(ctx: FakeAudioContext): Set<FakeNode> {
  const live = new Set<FakeNode>([ctx.destination]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of ctx.nodes) {
      if (live.has(node)) continue;
      for (const target of node.outputs) {
        const owner = target instanceof FakeParam ? target.owner : target;
        if (live.has(owner)) {
          live.add(node);
          changed = true;
          break;
        }
      }
    }
  }
  return live;
}

function measure() {
  const ctx = FakeAudioContext.instances[0];
  const live = reachesDestination(ctx);
  const inPath = (kind: string) =>
    ctx.nodes.filter((node) => node.kind === kind && live.has(node)).length;
  return {
    convolvers: inPath("convolver"),
    runningSources: ctx.nodes.filter(
      (node) =>
        node instanceof FakeBufferSource && node.started && !node.stopped,
    ).length,
    delays: inPath("delay"),
    biquads: inPath("biquad"),
    nodesInPath: live.size,
    suspended: ctx.state === "suspended",
  };
}

describe("audio effects graph idle cost", () => {
  let audio: HTMLAudioElement;
  let paused: boolean;
  let controller: PitchShifterController;

  const play = () => {
    paused = false;
    audio.dispatchEvent(new Event("play"));
    audio.dispatchEvent(new Event("playing"));
  };

  const pause = () => {
    paused = true;
    audio.dispatchEvent(new Event("pause"));
  };

  const settle = async () => {
    await vi.advanceTimersByTimeAsync(5000);
  };

  const start = async (params: AudioEffectsParams = {}) => {
    controller.attach(audio);
    play();
    controller.update(params);
    await settle();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    const win = window as any;
    delete win.__feel_audio_context;
    delete win.__feel_media_source_node;
    delete win.__feel_pitch_graph;
    win.AudioContext = FakeAudioContext;
    audio = document.createElement("audio");
    paused = true;
    Object.defineProperty(audio, "paused", { get: () => paused });
    controller = new PitchShifterController();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (window as any).AudioContext;
  });

  it("vocal reduction routes EQ and bypass through a reversible stereo side path", async () => {
    await start();
    controller.setInstrumental(true);
    const g = (audio as any).__feel_pitch_graph;
    expect(g.instrumentalDry.gain.value).toBe(0);
    expect(g.instrumentalWet.gain.value).toBe(0.8);
    expect(g.eqBypassGain.outputs.has(g.instrumentalInput)).toBe(true);
    expect(g.eqBypassGain.outputs.has(g.ctx.destination)).toBe(false);
    controller.setInstrumental(false);
    expect(g.instrumentalDry.gain.value).toBe(1);
    expect(g.instrumentalWet.gain.value).toBe(0);
  });
  it("neutral playing keeps only the dry path running", async () => {
    await start();
    expect(measure()).toMatchObject({
      convolvers: 0,
      runningSources: 0,
      delays: 0,
      biquads: 0,
      suspended: false,
    });
  });

  it("neutral paused suspends the context after the fade", async () => {
    await start();
    pause();
    await settle();
    expect(measure()).toMatchObject({
      convolvers: 0,
      runningSources: 0,
      biquads: 0,
      suspended: true,
    });
  });

  it("resumes the context as soon as playback starts again", async () => {
    await start();
    pause();
    await settle();
    play();
    expect(FakeAudioContext.instances[0].state).toBe("running");
  });

  it("reverb on connects only the convolver branch", async () => {
    await start({ isReverbEnabled: true, reverbLevel: 0.35 });
    expect(measure()).toMatchObject({
      convolvers: 1,
      runningSources: 0,
      biquads: 1,
      suspended: false,
    });
  });

  it("pitch on starts the shifter only while needed", async () => {
    await start({ isPitchLinked: false, pitchSemitones: 3 });
    expect(measure()).toMatchObject({
      convolvers: 0,
      runningSources: 12,
      delays: 4,
      biquads: 0,
      suspended: false,
    });
  });

  it("Bass Boost drives visible band gains through the output limiter without reducing the preamp", async () => {
    const preset = EQ_PRESETS.find((p) => p.id === "bass_boost")!;
    expect(preset.gains).toEqual([18, 18, 17.5, 13, 4, 0.5, 0, 0, 0, 0]);
    await start({ isEqEnabled: true, eqGains: preset.gains });
    const graph = (window as any).__feel_pitch_graph;
    expect(graph.eqFilters.map((f: FakeBiquad) => f.gain.value)).toEqual([18, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(graph.eqFilters[0].frequency.value).toBe(230);
    expect(graph.eqFilters[0].detune.value).toBe(650);
    expect(Array.from(graph.eqClipper.curve)).toEqual([-1, 1]);
    expect(graph.eqPreamp.gain.value).toBe(1);
    expect(graph.eqBypassGain.gain.value).toBe(0);
    expect(graph.masterOutputGain.outputs.has(graph.eqPreamp)).toBe(true);
    expect(graph.eqChainGain.outputs.has(graph.bassLimiter)).toBe(true);
    expect(graph.bassLimiter.outputs.has(graph.ctx.destination)).toBe(true);
    expect(graph.bassLimiter.ratio.value).toBe(1);
    controller.update({ isEqEnabled: false, eqGains: preset.gains });
    await settle();
    expect(graph.eqBypassGain.gain.value).toBe(1);
    expect(graph.eqChainGain.gain.value).toBe(0);
    expect(graph.bassLimiter.ratio.value).toBe(1);
  });

  it("eq on inserts the biquad chain", async () => {
    const bass = EQ_PRESETS.find((preset) => preset.id === "bass")!;
    await start({ isEqEnabled: true, eqGains: bass.gains });
    expect(measure()).toMatchObject({
      convolvers: 0,
      runningSources: 0,
      biquads: 10,
      suspended: false,
    });
  });

  it("tears effects down again when they go back to neutral", async () => {
    const bass = EQ_PRESETS.find((preset) => preset.id === "bass")!;
    await start({
      isReverbEnabled: true,
      reverbLevel: 0.5,
      isPitchLinked: false,
      pitchSemitones: -4,
      isEqEnabled: true,
      eqGains: bass.gains,
    });
    expect(measure()).toMatchObject({
      convolvers: 1,
      runningSources: 12,
      biquads: 11,
    });
    controller.update({});
    await settle();
    expect(measure()).toMatchObject({
      convolvers: 0,
      runningSources: 0,
      delays: 0,
      biquads: 0,
    });
    controller.update({ isPitchLinked: false, pitchSemitones: 2 });
    await settle();
    expect(measure()).toMatchObject({ runningSources: 12, delays: 4 });
  });

  it("keeps a re-enabled effect when toggled back before teardown", async () => {
    await start({ isReverbEnabled: true, reverbLevel: 0.4 });
    controller.update({});
    controller.update({ isReverbEnabled: true, reverbLevel: 0.4 });
    await settle();
    expect(measure().convolvers).toBe(1);
  });

  it("drives the same gains as before when effects are on", async () => {
    const bass = EQ_PRESETS.find((preset) => preset.id === "bass")!;
    await start({
      isReverbEnabled: true,
      reverbLevel: 0.35,
      isPitchLinked: false,
      pitchSemitones: 3,
      isEqEnabled: true,
      eqGains: bass.gains,
    });
    const graph = (window as any).__feel_pitch_graph;
    expect(graph.pitchDryGain.gain.value).toBe(0);
    expect(graph.pitchWetGain.gain.value).toBe(1);
    expect(graph.reverbSendGain.gain.value).toBe(1);
    expect(graph.reverbWetGain.gain.value).toBeCloseTo(0.35);
    expect(graph.convolver.buffer).not.toBeNull();
    expect(
      graph.eqFilters.map((filter: FakeBiquad) => filter.gain.value),
    ).toEqual(bass.gains);
    expect(graph.eqChainGain.gain.value).toBe(1);
    expect(graph.eqBypassGain.gain.value).toBe(0);
  });

  it("lets the reverb tail ring out before suspending", async () => {
    await start({ isReverbEnabled: true, reverbLevel: 0.35 });
    pause();
    await vi.advanceTimersByTimeAsync(1000);
    expect(measure().suspended).toBe(false);
    await settle();
    expect(measure().suspended).toBe(true);
  });

  it("goes back to sleep when effects change while paused", async () => {
    await start();
    pause();
    await settle();
    controller.resumeContext();
    expect(measure().suspended).toBe(false);
    await settle();
    expect(measure().suspended).toBe(true);
  });
});

