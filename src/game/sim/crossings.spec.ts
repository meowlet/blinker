import { describe, expect, it } from "vitest";

import { crossingClock, crossingPhase } from "./crossings";
import type { Crossing } from "./level";

const crossing: Crossing = {
  segmentId: 0,
  from: 100,
  to: 200,
  period: 1200,
  offset: 60,
  wait: 180,
  cross: 360,
};

describe("crossingPhase", () => {
  it("is clear before the offset, then waiting, then crossing, then clear", () => {
    expect(crossingPhase(crossing, 59)).toBe("clear");
    expect(crossingPhase(crossing, 60)).toBe("waiting");
    expect(crossingPhase(crossing, 239)).toBe("waiting");
    expect(crossingPhase(crossing, 240)).toBe("crossing");
    expect(crossingPhase(crossing, 599)).toBe("crossing");
    expect(crossingPhase(crossing, 600)).toBe("clear");
  });

  it("repeats every period", () => {
    for (const tick of [0, 59, 60, 239, 240, 599, 600, 1199])
      expect(crossingPhase(crossing, tick + 3 * crossing.period)).toBe(
        crossingPhase(crossing, tick),
      );
  });

  it("wraps an offset that is longer than the period or lies in the past", () => {
    expect(crossingPhase({ ...crossing, offset: 1260 }, 60)).toBe("waiting");
    expect(crossingPhase({ ...crossing, offset: -1140 }, 59)).toBe("clear");
    expect(crossingPhase({ ...crossing, offset: -1140 }, 60)).toBe("waiting");
  });

  it("has no waiting when the wait is 0 and no crossing when the walk is 0", () => {
    expect(crossingPhase({ ...crossing, wait: 0 }, 60)).toBe("crossing");
    expect(crossingPhase({ ...crossing, cross: 0 }, 240)).toBe("clear");
  });

  it("stays clear on a period that is not positive", () => {
    for (const period of [0, -1200])
      for (const tick of [0, 60, 300])
        expect(crossingPhase({ ...crossing, period }, tick)).toBe("clear");
  });

  it("reads the period, offset, wait and walk of the crossing it is given", () => {
    const other = { ...crossing, period: 600, offset: 0, wait: 60, cross: 60 };
    const ticks = [0, 59, 60, 119, 120, 599, 600, 660];
    expect(ticks.map((tick) => crossingPhase(other, tick))).toEqual([
      "waiting",
      "waiting",
      "crossing",
      "crossing",
      "clear",
      "clear",
      "waiting",
      "crossing",
    ]);
    expect(ticks.map((tick) => crossingPhase(crossing, tick))).toEqual([
      "clear",
      "clear",
      "waiting",
      "waiting",
      "waiting",
      "crossing",
      "clear",
      "clear",
    ]);
  });
});

describe("crossingClock", () => {
  it("counts the ticks spent in the phase", () => {
    expect(crossingClock(crossing, 60)).toEqual({ phase: "waiting", at: 0 });
    expect(crossingClock(crossing, 239)).toEqual({ phase: "waiting", at: 179 });
    expect(crossingClock(crossing, 240)).toEqual({ phase: "crossing", at: 0 });
    expect(crossingClock(crossing, 599)).toEqual({
      phase: "crossing",
      at: 359,
    });
    expect(crossingClock(crossing, 600)).toEqual({ phase: "clear", at: 0 });
    expect(crossingClock(crossing, 59)).toEqual({ phase: "clear", at: 659 });
  });
});
