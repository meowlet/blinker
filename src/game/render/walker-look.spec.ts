import { describe, expect, it } from "vitest";

import type { Crossing } from "@/game/sim/level";

import { walkerLook } from "./walker-look";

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
