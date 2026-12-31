import { describe, expect, it } from "vitest";
import { createFixedStep } from "./fixed-step";

function count(frames: number[], stepMs: number): number[] {
  const clock = createFixedStep(stepMs);
  return frames.map((frameMs) => {
    let steps = 0;
    clock.advance(frameMs, () => {
      steps += 1;
    });
    return steps;
  });
}

describe("createFixedStep", () => {
  it("runs one step per whole step of frame time", () => {
    expect(count([10, 20, 30], 10)).toEqual([1, 2, 3]);
  });

  it("carries the remainder into the next frame", () => {
    expect(count([4, 4, 4], 10)).toEqual([0, 0, 1]);
  });

  it("caps the steps of one long frame", () => {
    expect(count([1000, 10], 10)).toEqual([5, 1]);
  });

  it("returns how far the frame is into the next step", () => {
    const clock = createFixedStep(10);
    expect(clock.advance(15, () => undefined)).toBe(0.5);
  });
});
