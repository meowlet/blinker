import { describe, expect, it } from "vitest";

import { CUE_IDS } from "./cues";
import {
  BEDS,
  RECIPES,
  SAMPLE_CUES,
  recipeMs,
  recipePeak,
} from "./sound-recipes";

const PEAK_CEILING = 0.5;
const LONGEST_MS = 1200;
const CLICK_MS = 40;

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
    expect(BEDS.road.gain).toBeLessThanOrEqual(0.05);
    expect(BEDS.brake.gain).toBeLessThanOrEqual(0.06);
    expect(BEDS.road.highHz).toBeGreaterThan(BEDS.road.lowHz);
  });
});
