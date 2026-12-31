import { describe, expect, it } from "vitest";

import {
  POS_PER_METRE,
  brakeDistance,
  kmh,
  metres,
  seconds,
  speedToStopWithin,
} from "./units";

describe("units", () => {
  it("converts to integer sim units", () => {
    expect(kmh(50)).toBe(50_000);
    expect(metres(1)).toBe(216_000);
    expect(metres(4.5)).toBe(972_000);
    expect(seconds(1.5)).toBe(90);
  });

  it("adds speed to position once per tick", () => {
    expect((kmh(50) * 60) / POS_PER_METRE).toBeCloseTo(13.889, 3);
  });

  it("computes the braking distance from a speed", () => {
    expect(brakeDistance(kmh(50), 240)).toBe(5_208_333);
  });

  it("computes the speed that stops within a distance", () => {
    expect(speedToStopWithin(5_208_333, 240)).toBe(49_999);
    expect(speedToStopWithin(0, 240)).toBe(0);
    expect(speedToStopWithin(-1, 240)).toBe(0);
  });
});
