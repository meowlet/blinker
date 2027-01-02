import { describe, expect, it } from "vitest";

import { easeHeading, TURN_TIME_MS } from "./camera";

function turned(frameMs: number, totalMs: number, target: number): number {
  let heading = 0;
  for (let at = 0; at < totalMs; at += frameMs)
    heading = easeHeading(heading, target, frameMs);
  return heading;
}

describe("easeHeading", () => {
  it("covers 63% of a turn in one time constant", () => {
    expect(easeHeading(0, 1, TURN_TIME_MS)).toBeCloseTo(1 - Math.exp(-1));
  });

  it("turns the same amount at 30 and at 144 frames a second", () => {
    const slow = turned(1000 / 30, 1000, Math.PI / 2);
    const fast = turned(1000 / 144, 1000, Math.PI / 2);
    expect(Math.abs(slow - fast)).toBeLessThan(0.01);
  });

  it("goes the short way round at the ±π seam", () => {
    const next = easeHeading(3, -3, 100);
    expect(next).toBeGreaterThan(3);
    expect(next).toBeLessThan(3.3);
  });
});
