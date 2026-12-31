import { describe, expect, it } from "vitest";

import type { Crossing } from "@/game/sim/level";

import { ASSETS } from "@/game/assets/asset-ids";

import {
  walkerAsset,
  walkerFrame,
  walkerLook,
  walkerStyle,
  WALKER_FRAMES,
  WALKER_STYLES,
} from "./walker-look";

const crossing: Crossing = {
  segmentId: 0,
  from: 0,
  to: 1,
  period: 1200,
  offset: 0,
  wait: 180,
  cross: 360,
};

describe("walkerLook", () => {
  it("fades in at the edge over the first 25 ticks of waiting", () => {
    expect(walkerLook(crossing, 0)).toEqual({ part: 0, alpha: 0 });
    expect(walkerLook(crossing, 5)).toEqual({ part: 0, alpha: 0.2 });
    expect(walkerLook(crossing, 25)).toEqual({ part: 0, alpha: 1 });
    expect(walkerLook(crossing, 179)).toEqual({ part: 0, alpha: 1 });
  });

  it("walks from edge to edge while crossing", () => {
    expect(walkerLook(crossing, 180)).toEqual({ part: 0, alpha: 1 });
    expect(walkerLook(crossing, 360)).toEqual({ part: 0.5, alpha: 1 });
    expect(walkerLook(crossing, 539).part).toBeCloseTo(359 / 360);
  });

  it("fades out at the far edge over the first 30 ticks of clear", () => {
    expect(walkerLook(crossing, 540)).toEqual({ part: 1, alpha: 1 });
    expect(walkerLook(crossing, 555)).toEqual({ part: 1, alpha: 0.5 });
    expect(walkerLook(crossing, 570)).toEqual({ part: 1, alpha: 0 });
    expect(walkerLook(crossing, 1199)).toEqual({ part: 1, alpha: 0 });
  });
});

describe("walkerStyle", () => {
  it("is fixed for a walker and differs between the three of a crossing", () => {
    for (let index = 0; index < 6; index++) {
      const styles = [0, 1, 2].map((walker) => walkerStyle(index, walker));
      expect(new Set(styles).size).toBe(3);
      expect(styles).toEqual(
        [0, 1, 2].map((walker) => walkerStyle(index, walker)),
      );
    }
    expect(walkerStyle(0, 0)).not.toBe(walkerStyle(1, 0));
  });
});

describe("walkerFrame", () => {
  it("holds the first frame while waiting and swaps every stride", () => {
    expect(walkerFrame(0)).toBe(0);
    expect(walkerFrame(1)).toBe(0);
    expect(walkerFrame(1.2)).toBe(1);
    expect(walkerFrame(2.3)).toBe(0);
    expect(walkerFrame(-4)).toBe(0);
  });
});

describe("walkerAsset", () => {
  it("names an asset that exists for every style and frame", () => {
    for (const style of WALKER_STYLES)
      for (const frame of WALKER_FRAMES)
        expect(ASSETS[walkerAsset(style, frame)].file).toBe(
          `people/walker-${style}-${frame}.svg`,
        );
  });
});
