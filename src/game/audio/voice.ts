import { CUE_IDS, type CueId } from "./cues";
import { recipeMs, type Bed, type Recipe, type Tone } from "./sound-recipes";

const NOISE_SECONDS = 2;
const NOISE_SEED = 0x2f6e2b1;
const MAX_ATTACK_S = 0.008;
const ATTACK_SHARE = 0.2;
const FLOOR = 0.001;
const TAIL_S = 0.01;
const BED_GLIDE_S = 0.08;
const RELEASE_S = 0.003;
const RELEASE_STOP_S = 0.02;

export const LEAD_S = 0.045;
const QUANTUM_FRAMES = 128;

export function leadOf(sampleRate: number): number {
  const quantum = QUANTUM_FRAMES / sampleRate;
  return Math.ceil(LEAD_S / quantum) * quantum;
}

export function soon(context: BaseAudioContext): number {
  return context.currentTime + leadOf(context.sampleRate);
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseOf(context: BaseAudioContext): AudioBuffer {
  const made = noises.get(context);
  if (made) return made;
  const length = Math.round(context.sampleRate * NOISE_SECONDS);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = NOISE_SEED;
  for (let n = 0; n < length; n++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[n] = seed / 0x80000000 - 1;
  }
  noises.set(context, buffer);
  return buffer;
}

function noiseSource(context: BaseAudioContext): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = noiseOf(context);
  source.loop = true;
  return source;
}

function sourceOf(
  context: BaseAudioContext,
  tone: Tone,
  start: number,
  end: number,
): AudioScheduledSourceNode {
  if (tone.wave === "noise") return noiseSource(context);
  const source = context.createOscillator();
  source.type = tone.wave;
  source.frequency.setValueAtTime(tone.fromHz, start);
  if (tone.toHz !== tone.fromHz)
    source.frequency.exponentialRampToValueAtTime(tone.toHz, end);
  return source;
}

function playTone(
  context: BaseAudioContext,
  to: AudioNode,
  tone: Tone,
  at: number,
): void {
  const start = at + tone.startMs / 1000;
  const length = tone.lengthMs / 1000;
  const end = start + length;
  const source = sourceOf(context, tone, start, end);
  const level = context.createGain();
  level.gain.setValueAtTime(0, start);
  level.gain.linearRampToValueAtTime(
    tone.peak,
    start + Math.min(MAX_ATTACK_S, length * ATTACK_SHARE),
  );
  level.gain.exponentialRampToValueAtTime(FLOOR, end);
  if (tone.filter) {
    const filter = context.createBiquadFilter();
    filter.type = tone.filter.type;
    filter.frequency.value = tone.filter.hz;
    filter.Q.value = tone.filter.q;
    source.connect(filter);
    filter.connect(level);
  } else source.connect(level);
  level.connect(to);
  source.start(start);
  source.stop(end + TAIL_S);
}

export function playRecipe(
  context: BaseAudioContext,
  to: AudioNode,
  recipe: Recipe,
  at: number,
): void {
  for (const tone of recipe.tones) playTone(context, to, tone, at);
}

export function renderRecipe(
  recipe: Recipe,
  sampleRate: number,
): Promise<AudioBuffer> {
  const frames = Math.ceil((recipeMs(recipe) / 1000 + TAIL_S) * sampleRate);
  const context = new OfflineAudioContext(1, frames, sampleRate);
  playRecipe(context, context.destination, recipe, 0);
  return context.startRendering();
}

export async function renderCues(
  recipes: Record<CueId, Recipe>,
  sampleRate: number,
): Promise<Map<CueId, AudioBuffer>> {
  return new Map(
    await Promise.all(
      CUE_IDS.map(
        async (id) =>
          [id, await renderRecipe(recipes[id], sampleRate)] as const,
      ),
    ),
  );
}

export type CueVoice = {
  source: AudioBufferSourceNode;
  release(from: number): void;
};

export function playBuffer(
  context: BaseAudioContext,
  to: AudioNode,
  buffer: AudioBuffer,
  detune: number,
  delayS: number,
  spread: number = Math.random() * 2 - 1,
): CueVoice {
  const source = context.createBufferSource();
  const level = context.createGain();
  const start = delayS > 0 ? context.currentTime + delayS : 0;
  source.buffer = buffer;
  source.playbackRate.value = 1 + spread * detune;
  source.connect(level);
  level.connect(to);
  source.addEventListener("ended", () => {
    source.disconnect();
    level.disconnect();
  });
  source.start(start);
  return {
    source,
    release(from) {
      if (from <= start) {
        source.stop(from);
        return;
      }
      level.gain.setTargetAtTime(0, from, RELEASE_S);
      source.stop(from + RELEASE_STOP_S);
    },
  };
}

export type BedVoice = { set(level: number): void; stop(): void };

export function startBed(
  context: BaseAudioContext,
  to: AudioNode,
  bed: Bed,
): BedVoice {
  const source = noiseSource(context);
  const filter = context.createBiquadFilter();
  const level = context.createGain();
  filter.type = bed.filter;
  filter.frequency.value = bed.lowHz;
  filter.Q.value = bed.q;
  level.gain.value = 0;
  source.connect(filter);
  filter.connect(level);
  level.connect(to);
  source.start();
  return {
    set(share) {
      const amount = Math.min(1, Math.max(0, share));
      const now = soon(context);
      level.gain.setTargetAtTime(amount * bed.gain, now, BED_GLIDE_S);
      filter.frequency.setTargetAtTime(
        bed.lowHz + (bed.highHz - bed.lowHz) * amount,
        now,
        BED_GLIDE_S,
      );
    },
    stop() {
      source.stop();
      source.disconnect();
      filter.disconnect();
      level.disconnect();
    },
  };
}
