import { describe, expect, it } from "vitest";

import { CUE_IDS } from "./cues";
import {
  BEDS,
  RECIPES,
  SAMPLE_CUES,
  recipeMs,
  recipePeak,
  type Bed,
  type Recipe,
} from "./sound-recipes";

const PEAK_CEILING = 0.5;
const LONGEST_MS = 1200;
const CLICK_MS = 40;
const HIGHEST_HZ = 20_000;

function positive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function pitched(hz: number): boolean {
  return positive(hz) && hz <= HIGHEST_HZ;
}

function recipeFaults(recipe: Recipe): string[] {
  const faults: string[] = [];
  if (!(recipe.detune >= 0 && recipe.detune < 1)) faults.push("detune");
  recipe.tones.forEach((tone, index) => {
    const bad = (name: string) => faults.push(`tone ${index} ${name}`);
    if (!positive(tone.lengthMs)) bad("lengthMs");
    if (!(Number.isFinite(tone.startMs) && tone.startMs >= 0)) bad("startMs");
    if (!positive(tone.peak)) bad("peak");
    if (tone.wave !== "noise" && !pitched(tone.fromHz)) bad("fromHz");
    if (tone.wave !== "noise" && !pitched(tone.toHz)) bad("toHz");
    if (tone.filter && !pitched(tone.filter.hz)) bad("filter hz");
    if (tone.filter && !positive(tone.filter.q)) bad("filter q");
  });
  return faults;
}

function bedFaults(bed: Bed): string[] {
  return (["lowHz", "highHz", "q", "gain"] as const).filter(
    (name) =>
      !positive(bed[name]) ||
      (name !== "gain" && name !== "q" && !pitched(bed[name])),
  );
}

describe("the sound recipes", () => {
  it("every cue id has a recipe with at least one tone", () => {
    expect(Object.keys(RECIPES).toSorted()).toEqual([...CUE_IDS].toSorted());
    for (const id of CUE_IDS)
      expect([id, RECIPES[id].tones.length > 0]).toEqual([id, true]);
  });

  it.each(CUE_IDS)("%s stays under the level and length ceilings", (id) => {
    const recipe = RECIPES[id];
    expect(recipePeak(recipe)).toBeLessThanOrEqual(PEAK_CEILING);
    expect(recipePeak(recipe)).toBeGreaterThan(0);
    expect(recipeMs(recipe)).toBeLessThanOrEqual(LONGEST_MS);
    for (const tone of recipe.tones) {
      expect(tone.lengthMs).toBeGreaterThan(0);
      expect(tone.startMs).toBeGreaterThanOrEqual(0);
      expect(tone.peak).toBeGreaterThan(0);
      if (tone.wave !== "noise") expect(tone.fromHz).toBeGreaterThan(0);
    }
  });

  it.each(CUE_IDS)("%s has only values Web Audio accepts", (id) => {
    expect(recipeFaults(RECIPES[id])).toEqual([]);
  });

  it("the beds have only values Web Audio accepts", () => {
    expect(bedFaults(BEDS.road)).toEqual([]);
    expect(bedFaults(BEDS.brake)).toEqual([]);
  });

  it("a recipe Web Audio would refuse is reported", () => {
    const [tone] = RECIPES.fineLarge.tones;
    if (!tone) throw new Error("fineLarge has no tone");
    const broken = (patch: Partial<typeof tone>): Recipe => ({
      tones: [{ ...tone, ...patch }],
      detune: 0,
    });
    expect(recipeFaults(broken({ toHz: 0 }))).toEqual(["tone 0 toHz"]);
    expect(recipeFaults(broken({ toHz: -220 }))).toEqual(["tone 0 toHz"]);
    expect(recipeFaults(broken({ fromHz: Number.NaN }))).toEqual([
      "tone 0 fromHz",
    ]);
    expect(recipeFaults(broken({ toHz: 48_000 }))).toEqual(["tone 0 toHz"]);
    expect(recipeFaults(broken({ peak: Infinity }))).toEqual(["tone 0 peak"]);
    expect(recipeFaults(broken({ lengthMs: 0 }))).toEqual(["tone 0 lengthMs"]);
    expect(recipeFaults(broken({ startMs: Number.NaN }))).toEqual([
      "tone 0 startMs",
    ]);
    expect(
      recipeFaults(broken({ filter: { type: "lowpass", hz: 0, q: 0 } })),
    ).toEqual(["tone 0 filter hz", "tone 0 filter q"]);
    expect(recipeFaults({ tones: [tone], detune: Number.NaN })).toEqual([
      "detune",
    ]);
    expect(recipeFaults({ tones: [tone], detune: 1 })).toEqual(["detune"]);
    expect(bedFaults({ ...BEDS.road, lowHz: 0, gain: Number.NaN })).toEqual([
      "lowHz",
      "gain",
    ]);
  });

  it("the indicator clicks are short", () => {
    expect(recipeMs(RECIPES.signalTick)).toBeLessThanOrEqual(CLICK_MS);
    expect(recipeMs(RECIPES.signalTock)).toBeLessThanOrEqual(CLICK_MS);
  });

  it("the tick is pitched above the tock", () => {
    const pitch = (id: "signalTick" | "signalTock") =>
      RECIPES[id].tones.find(({ wave }) => wave !== "noise")?.fromHz ?? 0;
    expect(pitch("signalTick")).toBeGreaterThan(pitch("signalTock"));
  });

  it("a heavier fine is longer", () => {
    const small = recipeMs(RECIPES.fineSmall);
    const medium = recipeMs(RECIPES.fineMedium);
    expect(medium).toBeGreaterThan(small);
    expect(recipeMs(RECIPES.fineLarge)).toBeGreaterThan(medium);
  });

  it("fines and clicks are never varied", () => {
    for (const id of SAMPLE_CUES) expect(RECIPES[id].detune).toBe(0);
  });

  it("the beds stay under their own ceilings", () => {
    expect(BEDS.road.gain).toBeGreaterThanOrEqual(0.15);
    expect(BEDS.road.gain).toBeLessThanOrEqual(0.2);
    expect(BEDS.brake.gain).toBeLessThanOrEqual(0.06);
    expect(BEDS.road.highHz).toBeGreaterThan(BEDS.road.lowHz);
  });
});
