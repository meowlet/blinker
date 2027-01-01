import type { CueId } from "./cues";

export type Tone = {
  wave: OscillatorType | "noise";
  fromHz: number;
  toHz: number;
  startMs: number;
  lengthMs: number;
  peak: number;
  filter: { type: "lowpass" | "bandpass"; hz: number; q: number } | null;
};

export type Recipe = { tones: readonly Tone[]; detune: number };

export type Bed = {
  filter: "lowpass" | "bandpass";
  lowHz: number;
  highHz: number;
  q: number;
  gain: number;
};

function note(
  wave: OscillatorType,
  hz: number,
  startMs: number,
  lengthMs: number,
  peak: number,
  filter: Tone["filter"] = null,
): Tone {
  return { wave, fromHz: hz, toHz: hz, startMs, lengthMs, peak, filter };
}

function hiss(hz: number, lengthMs: number, peak: number): Tone {
  return {
    wave: "noise",
    fromHz: 0,
    toHz: 0,
    startMs: 0,
    lengthMs,
    peak,
    filter: { type: "bandpass", hz, q: 1.5 },
  };
}

const SOFT = { type: "lowpass", hz: 1400, q: 0.7 } as const;

const SIGNAL_TICK: Recipe = {
  tones: [note("sine", 1200, 0, 12, 0.1), hiss(3000, 8, 0.12)],
  detune: 0,
};
const SIGNAL_TOCK: Recipe = {
  tones: [note("sine", 900, 0, 12, 0.1), hiss(2200, 8, 0.12)],
  detune: 0,
};
const FINE_SMALL: Recipe = {
  tones: [
    note("triangle", 392, 0, 110, 0.14),
    note("triangle", 330, 110, 150, 0.14),
  ],
  detune: 0,
};
const FINE_MEDIUM: Recipe = {
  tones: [
    note("triangle", 392, 0, 170, 0.18),
    note("triangle", 311, 170, 230, 0.18),
  ],
  detune: 0,
};
const FINE_LARGE: Recipe = {
  tones: [
    note("sawtooth", 392, 0, 200, 0.16, SOFT),
    note("sawtooth", 311, 200, 200, 0.16, SOFT),
    note("sawtooth", 233, 400, 400, 0.18, SOFT),
  ],
  detune: 0,
};
const BEEP: Recipe = { tones: [note("sine", 660, 0, 90, 0.15)], detune: 0 };

export const SAMPLE_CUES: readonly CueId[] = [
  "signalTick",
  "signalTock",
  "fineSmall",
  "fineMedium",
  "fineLarge",
];

export const RECIPES: Record<CueId, Recipe> = {
  signalTick: SIGNAL_TICK,
  signalTock: SIGNAL_TOCK,
  laneStart: BEEP,
  laneBarred: BEEP,
  overLimit: BEEP,
  screech: BEEP,
  cargoShift: BEEP,
  fineSmall: FINE_SMALL,
  fineMedium: FINE_MEDIUM,
  fineLarge: FINE_LARGE,
  bonus: BEEP,
  turnNow: BEEP,
  turnUnset: BEEP,
  crash: BEEP,
  runFailed: BEEP,
  delivered: BEEP,
  star1: BEEP,
  star2: BEEP,
  star3: BEEP,
  uiPause: BEEP,
  uiResume: BEEP,
  uiRestart: BEEP,
};

export const BEDS: Record<"road" | "brake", Bed> = {
  road: { filter: "lowpass", lowHz: 180, highHz: 900, q: 0.7, gain: 0.05 },
  brake: { filter: "bandpass", lowHz: 700, highHz: 700, q: 2, gain: 0.06 },
};

export function recipeMs(recipe: Recipe): number {
  return Math.max(
    0,
    ...recipe.tones.map(({ startMs, lengthMs }) => startMs + lengthMs),
  );
}

export function recipePeak(recipe: Recipe): number {
  return recipe.tones.reduce((sum, { peak }) => sum + peak, 0);
}
