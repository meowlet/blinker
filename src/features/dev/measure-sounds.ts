import { CUE_IDS, type CueId } from "@/game/audio/cues";
import { BEDS, RECIPES, recipeMs } from "@/game/audio/sound-recipes";
import { playRecipe, startBed } from "@/game/audio/voice";

export type Measured = { peak: number; rms: number; ms: number };
export type BedName = keyof typeof BEDS;
export type Measures = {
  cues: Partial<Record<CueId, Measured>>;
  beds: Record<BedName, Measured>;
};

const RATE = 44_100;
const AUDIBLE = 0.001;
const TAIL_MS = 60;
const BED_SETTLE_S = 1;
const BED_SECONDS = 2;

function measure(samples: Float32Array, from = 0): Measured {
  let peak = 0;
  let last = from - 1;
  for (let n = from; n < samples.length; n++) {
    const size = Math.abs(samples[n] ?? 0);
    if (size > peak) peak = size;
    if (size > AUDIBLE) last = n;
  }
  let squares = 0;
  for (let n = from; n <= last; n++) squares += (samples[n] ?? 0) ** 2;
  const length = last + 1 - from;
  return {
    peak,
    rms: length > 0 ? Math.sqrt(squares / length) : 0,
    ms: Math.round((length * 1000) / RATE),
  };
}

async function measureCue(id: CueId): Promise<Measured> {
  const recipe = RECIPES[id];
  const length = Math.ceil((RATE * (recipeMs(recipe) + TAIL_MS)) / 1000);
  const context = new OfflineAudioContext(1, length, RATE);
  playRecipe(context, context.destination, recipe, 0, 0);
  return measure((await context.startRendering()).getChannelData(0));
}

async function measureBed(name: BedName): Promise<Measured> {
  const context = new OfflineAudioContext(1, RATE * BED_SECONDS, RATE);
  startBed(context, context.destination, BEDS[name]).set(1);
  const rendered = await context.startRendering();
  return measure(rendered.getChannelData(0), RATE * BED_SETTLE_S);
}

export async function measureSounds(): Promise<Measures> {
  const [measured, road, brake] = await Promise.all([
    Promise.all(CUE_IDS.map(measureCue)),
    measureBed("road"),
    measureBed("brake"),
  ]);
  const cues: Measures["cues"] = {};
  CUE_IDS.forEach((id, index) => {
    cues[id] = measured[index];
  });
  return { cues, beds: { road, brake } };
}
