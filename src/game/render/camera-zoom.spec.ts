import { describe, expect, it } from "vitest";

import { BRAKE_MAX, MAX_SPEED } from "@/game/sim/tuning";
import { brakeDistance, kmh, POS_PER_METRE } from "@/game/sim/units";

import {
  easeViewSpeed,
  frameFor,
  lookAheadM,
  MAX_PIXELS_PER_METRE,
  MIN_PIXELS_PER_METRE,
  screenScale,
  stoppingDistanceM,
  stoppingDistancesM,
  TURN_LEAD_MAX,
  turnLead,
  visibleAheadM,
} from "./camera-zoom";

const stops = stoppingDistancesM(1000);
const SCREENS = [
  { width: 1280, height: 800 },
  { width: 800, height: 500 },
];

function eased(frameMs: number, totalMs: number, target: number): number {
  let speed = 0;
  for (let at = 0; at < totalMs; at += frameMs)
    speed = easeViewSpeed(speed, target, frameMs);
  return speed;
}

describe("stopping distance", () => {
  it("is zero at rest and grows with speed", () => {
    expect(stoppingDistanceM(stops, 0)).toBe(0);
    for (let speed = 1; speed <= 90; speed += 1)
      expect(stoppingDistanceM(stops, kmh(speed))).toBeGreaterThan(
        stoppingDistanceM(stops, kmh(speed - 1)),
      );
  });

  it("is longer than a stop at full braking from the first tick", () => {
    const hardest = brakeDistance(kmh(50), BRAKE_MAX) / POS_PER_METRE;
    expect(stoppingDistanceM(stops, kmh(50))).toBeGreaterThan(hardest);
    expect(stoppingDistanceM(stops, kmh(50))).toBeLessThan(hardest * 2);
  });

  it("is longer on a slippery road", () => {
    const wet = stoppingDistancesM(700);
    expect(stoppingDistanceM(wet, kmh(60))).toBeGreaterThan(
      stoppingDistanceM(stops, kmh(60)),
    );
  });
});

describe("frameFor", () => {
  it.each(SCREENS)(
    "shows the stop plus two seconds of road at every speed on $width×$height",
    ({ height }) => {
      for (let speed = 0; speed <= 90; speed += 1) {
        const frame = frameFor(stops, height, kmh(speed));
        expect(visibleAheadM(frame, height)).toBeGreaterThanOrEqual(
          lookAheadM(stops, kmh(speed)) - 1e-9,
        );
      }
    },
  );

  it("is tight at rest and wider at speed", () => {
    const rest = frameFor(stops, 800, 0);
    const fast = frameFor(stops, 800, MAX_SPEED);
    expect(rest.pixelsPerMetre).toBeGreaterThan(11);
    expect(rest.pixelsPerMetre).toBeLessThan(12);
    expect(fast.pixelsPerMetre).toBeLessThan(rest.pixelsPerMetre / 1.5);
    expect(fast.carFromBottom).toBeLessThan(rest.carFromBottom);
  });

  it("never widens as the car slows and never jumps", () => {
    let before = frameFor(stops, 800, 0);
    for (let speed = 0.25; speed <= 90; speed += 0.25) {
      const frame = frameFor(stops, 800, kmh(speed));
      expect(frame.pixelsPerMetre).toBeLessThanOrEqual(before.pixelsPerMetre);
      expect(before.pixelsPerMetre / frame.pixelsPerMetre).toBeLessThan(1.01);
      before = frame;
    }
  });

  it("stays inside the zoom limits on a tiny and on a huge screen", () => {
    expect(frameFor(stops, 200, MAX_SPEED).pixelsPerMetre).toBe(
      MIN_PIXELS_PER_METRE,
    );
    expect(frameFor(stops, 2160, 0).pixelsPerMetre).toBe(MAX_PIXELS_PER_METRE);
  });
});

describe("easeViewSpeed", () => {
  it("moves the same amount at 30 and at 144 frames a second", () => {
    const slow = eased(1000 / 30, 600, kmh(60));
    const fast = eased(1000 / 144, 600, kmh(60));
    expect(Math.abs(slow - fast)).toBeLessThan(kmh(0.5));
  });

  it("widens faster than it tightens", () => {
    const up = easeViewSpeed(0, kmh(50), 200);
    const down = kmh(50) - easeViewSpeed(kmh(50), 0, 200);
    expect(up).toBeGreaterThan(down * 2);
  });

  it("never overshoots", () => {
    expect(easeViewSpeed(0, kmh(50), 10_000)).toBeLessThanOrEqual(kmh(50));
    expect(easeViewSpeed(kmh(50), 0, 10_000)).toBeGreaterThanOrEqual(0);
  });
});

describe("turnLead", () => {
  it("is zero when the camera faces the way the car does", () => {
    expect(turnLead(0)).toBe(0);
  });

  it("leans with the turn and stays bounded", () => {
    expect(turnLead(0.3)).toBeGreaterThan(0);
    expect(turnLead(-0.3)).toBe(-turnLead(0.3));
    expect(Math.abs(turnLead(Math.PI))).toBeLessThanOrEqual(TURN_LEAD_MAX);
  });
});

describe("screenScale", () => {
  it("leaves a thing alone while its size on screen is in range", () => {
    expect(screenScale(24, 7, 14, 20)).toBe(1);
  });

  it("holds the smallest size when the camera is far out", () => {
    const scale = screenScale(24, 3.75, 14, 20);
    expect((24 * scale * 3.75) / 10).toBeCloseTo(14);
  });

  it("holds the largest size when the camera is close", () => {
    const scale = screenScale(24, 11.5, 14, 20);
    expect((24 * scale * 11.5) / 10).toBeCloseTo(20);
  });
});
