import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { segmentOf } from "@/game/sim/level";

import { HALF_MEDIAN_M } from "./geometry";
import {
  MEDIAN_NOSE_SETBACK_M,
  medianOutline,
  medianSpan,
} from "./median-shape";
import { WORLD_PER_M } from "./palette";
import { lengthM } from "./road-shapes";

const town = loadLevel("test-town");
const avenue = segmentOf(town, 4);

function bounds(flat: readonly number[]) {
  const xs = flat.filter((_, n) => n % 2 === 0);
  const ys = flat.filter((_, n) => n % 2 === 1);
  return {
    left: Math.min(...xs) / WORLD_PER_M,
    right: Math.max(...xs) / WORLD_PER_M,
    top: Math.min(...ys) / WORLD_PER_M,
    bottom: Math.max(...ys) / WORLD_PER_M,
  };
}

describe("median", () => {
  it("has none on an undivided road", () => {
    expect(medianSpan(segmentOf(town, 0))).toBeNull();
    expect(medianOutline(segmentOf(town, 0), 0)).toEqual([]);
  });

  it("ends in a nose set back from both junction mouths", () => {
    const box = bounds(medianOutline(avenue, 0));
    const start = (avenue.shape[0]?.[0] ?? 0) / 1000;
    expect(box.left).toBeCloseTo(start + MEDIAN_NOSE_SETBACK_M, 1);
    expect(box.right).toBeCloseTo(
      start + lengthM(avenue) - MEDIAN_NOSE_SETBACK_M,
      1,
    );
  });

  it("is as wide as the level's median and grows evenly", () => {
    const box = bounds(medianOutline(avenue, 0));
    expect(box.bottom - box.top).toBeCloseTo(HALF_MEDIAN_M * 2);
    const grown = bounds(medianOutline(avenue, 0.25));
    expect(grown.bottom - grown.top).toBeCloseTo(HALF_MEDIAN_M * 2 + 0.5);
    expect(box.left - grown.left).toBeCloseTo(0.25, 1);
  });

  it("gives the same outline from either carriageway", () => {
    const back = bounds(medianOutline(segmentOf(town, 5), 0));
    const there = bounds(medianOutline(avenue, 0));
    expect(back.left).toBeCloseTo(there.left, 1);
    expect(back.right).toBeCloseTo(there.right, 1);
  });
});
