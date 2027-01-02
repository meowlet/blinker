import { createAudioGate } from "./audio-gate";
import type { BedLevels, CueId, SoundOutput, SoundStatus } from "./cues";
import { limiterInto } from "./limiter";
import { BEDS, RECIPES } from "./sound-recipes";
import {
  playBuffer,
  renderCues,
  soon,
  startBed,
  type BedVoice,
  type CueVoice,
} from "./voice";

export const MASTER_GAIN = 0.8;
export const CUE_GAIN = 2.5;
export const UI_GAIN = 1.75;
export const MAX_VOICES = 8;
const DUCKED = 0.3;
const HOLD_S = 0.05;
const MUTE_S = 0.01;
const GLIDE_CONSTANTS = 4;
const DUCK_IN_S = 0.02;
const DUCK_OUT_S = 0.1;
const METER_SAMPLES = 16_384;

type Graph = {
  context: AudioContext;
  sfx: GainNode;
  ui: GainNode;
  world: GainNode;
  bedDuck: GainNode;
  master: GainNode;
  meter: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  road: BedVoice;
  brake: BedVoice;
};

function gainOf(context: AudioContext, to: AudioNode, value = 1): GainNode {
  const node = context.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}

function build(context: AudioContext, muted: boolean, held: boolean): Graph {
  const limiter = limiterInto(context, context.destination);
  const meter = context.createAnalyser();
  meter.fftSize = METER_SAMPLES;
  const master = gainOf(context, limiter, muted ? 0 : MASTER_GAIN);
  master.connect(meter);
  const world = gainOf(context, master, held ? 0 : 1);
  const bedDuck = gainOf(context, world);
  return {
    context,
    sfx: gainOf(context, world, CUE_GAIN),
    ui: gainOf(context, master, UI_GAIN),
    world,
    bedDuck,
    master,
    meter,
    samples: new Float32Array(METER_SAMPLES),
    road: startBed(context, bedDuck, BEDS.road),
    brake: startBed(context, bedDuck, BEDS.brake),
  };
}

function quietly(work: () => void): void {
  try {
    work();
  } catch {
    return;
  }
}

function glide(graph: Graph, node: GainNode, to: number, over: number): number {
  const now = soon(graph.context);
  node.gain.cancelScheduledValues(now);
  node.gain.setTargetAtTime(to, now, over / GLIDE_CONSTANTS);
  return now;
}

export function createWebAudioOutput(
  onStatus: (status: SoundStatus) => void,
): SoundOutput & { level(): number } {
  const voices: CueVoice[] = [];
  const fading = new Set<CueVoice>();
  let graph: Graph | null = null;
  let buffers: Map<CueId, AudioBuffer> | null = null;
  let running = false;
  let muted = false;
  let held = false;
  let opensAt = 0;
  let beds: BedLevels = { road: 0, brake: 0 };

  function fail(): void {
    release();
    onStatus("failed");
  }

  const gate = createAudioGate(
    () => new AudioContext({ latencyHint: "interactive" }),
    (status) => {
      if (status === "failed") fail();
      else if (status === "on") {
        running = true;
        if (buffers !== null) onStatus("on");
      } else onStatus(status);
    },
  );

  function render(made: Graph): void {
    renderCues(RECIPES, made.context.sampleRate).then(
      (rendered) => {
        if (graph !== made) return;
        buffers = rendered;
        if (running) onStatus("on");
      },
      () => {
        if (graph === made) fail();
      },
    );
  }

  function guarded(work: (graph: Graph) => void): void {
    if (graph === null) return;
    try {
      work(graph);
    } catch {
      fail();
    }
  }

  function gesture(): void {
    gate.gesture();
    const context = gate.context();
    if (context === null || graph !== null) return;
    try {
      graph = build(context, muted, held);
      graph.road.set(beds.road);
      graph.brake.set(beds.brake);
      render(graph);
    } catch {
      fail();
    }
  }

  const onKey = (event: KeyboardEvent) => {
    if (!event.repeat) gesture();
  };
  const onVisibility = () => gate.setHidden(document.hidden);
  window.addEventListener("keydown", onKey);
  window.addEventListener("pointerdown", gesture);
  document.addEventListener("visibilitychange", onVisibility);

  function silence(context: AudioContext, voice: CueVoice): void {
    fading.add(voice);
    voice.release(soon(context));
  }

  function fadeAll({ context }: Graph): void {
    for (const voice of voices.splice(0)) silence(context, voice);
  }

  function cutAll(): void {
    for (const voice of voices.splice(0)) fading.add(voice);
    for (const { source } of fading) quietly(() => source.stop());
    fading.clear();
  }

  function ended(voice: CueVoice): void {
    fading.delete(voice);
    const index = voices.indexOf(voice);
    if (index !== -1) voices.splice(index, 1);
  }

  function release(): void {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("pointerdown", gesture);
    document.removeEventListener("visibilitychange", onVisibility);
    const made = graph;
    graph = null;
    buffers = null;
    cutAll();
    if (made !== null) {
      quietly(() => made.road.stop());
      quietly(() => made.brake.stop());
    }
    gate.destroy();
  }

  return {
    play(cue) {
      guarded(({ context, ui, sfx }) => {
        const buffer = buffers?.get(cue.id);
        if (context.state !== "running" || buffer === undefined || muted)
          return;
        for (const oldest of voices.splice(0, voices.length + 1 - MAX_VOICES))
          silence(context, oldest);
        const voice = playBuffer(
          context,
          cue.id.startsWith("ui") ? ui : sfx,
          buffer,
          RECIPES[cue.id].detune,
          Math.max(cue.delayMs / 1000, opensAt - context.currentTime),
        );
        voices.push(voice);
        voice.source.addEventListener("ended", () => ended(voice));
      });
    },
    setBeds(levels) {
      beds = levels;
      guarded(({ road, brake }) => {
        road.set(levels.road);
        brake.set(levels.brake);
      });
    },
    duck(ms) {
      guarded(({ context, bedDuck }) => {
        const now = soon(context);
        bedDuck.gain.cancelScheduledValues(now);
        bedDuck.gain.setTargetAtTime(DUCKED, now, DUCK_IN_S);
        bedDuck.gain.setTargetAtTime(1, now + ms / 1000, DUCK_OUT_S);
      });
    },
    setWorldHeld(next) {
      held = next;
      guarded((made) => void glide(made, made.world, next ? 0 : 1, HOLD_S));
    },
    setMuted(next) {
      muted = next;
      guarded((made) => {
        opensAt = glide(made, made.master, next ? 0 : MASTER_GAIN, MUTE_S);
      });
    },
    stopAll() {
      guarded(fadeAll);
    },
    level() {
      let peak = 0;
      guarded(({ context, meter, samples }) => {
        if (context.state !== "running") return;
        meter.getFloatTimeDomainData(samples);
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      });
      return peak;
    },
    destroy: release,
  };
}
