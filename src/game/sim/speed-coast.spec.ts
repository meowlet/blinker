import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { controlSpeed, cruiseTarget } from "./speed";
import { codesOf, drive, patchSegment, startInLane } from "./testing";
import { CRUISE_SETTLE, MAX_SPEED, SPEEDING_MARGIN } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }));

function settled(speed: number, allowed: number): number {
  let car = { speed, brakeTicks: 0 };
  for (let n = 0; n < 200; n++) car = controlSpeed(car, [], 1000, allowed);
  expect(controlSpeed(car, [], 1000, allowed).speed).toBe(car.speed);
  return car.speed;
}

describe("coasting", () => {
  it("settles on the nearest 10 km/h when close to it", () => {
    const cruise = drive(
      level,
      [
        [0, "throttle", "press"],
        [240, "throttle", "release"],
      ],
      500,
    );
    expect(cruise.car.speed).toBe(kmh(50));
  });

  it("keeps a speed that is far from every 10 km/h", () => {
    const noSnap = drive(
      level,
      [
        [0, "throttle", "press"],
        [228, "throttle", "release"],
      ],
      500,
    );
    expect(noSnap.car.speed).toBe(45_600);
  });

  it("settles down as well as up, at exactly the snap distance, by 0.1 km/h a tick", () => {
    const coasted = (speed: number, ticks: number) =>
      drive(level, [], ticks, startInLane(level, { speed })).car.speed;
    expect(CRUISE_SETTLE).toBe(100);
    expect(coasted(54_000, 1)).toBe(53_900);
    expect(coasted(54_000, 39)).toBe(50_100);
    expect(coasted(54_000, 40)).toBe(kmh(50));
    expect(coasted(54_000, 400)).toBe(kmh(50));
    expect(coasted(46_000, 1)).toBe(46_100);
    expect(coasted(46_000, 40)).toBe(kmh(50));
    expect(coasted(46_000, 400)).toBe(kmh(50));
    expect(coasted(50_050, 1)).toBe(kmh(50));
    expect(coasted(49_950, 1)).toBe(kmh(50));
    expect(coasted(54_001, 400)).toBe(54_001);
    expect(coasted(45_999, 400)).toBe(45_999);
  });

  it("never settles upward below 10 km/h", () => {
    const coasted = (speed: number) =>
      drive(level, [], 200, startInLane(level, { speed })).car.speed;
    for (let speed = kmh(5); speed < kmh(10); speed += 100)
      expect(coasted(speed)).toBe(speed);
    expect(coasted(kmh(10))).toBe(kmh(10));
    expect(coasted(14_000)).toBe(kmh(10));
    expect(coasted(16_000)).toBe(kmh(20));
  });

  it("gains nothing from letting go of the throttle for a tick now and then", () => {
    const ticksTo = (target: number, hold: number) => {
      let car = { speed: kmh(10), brakeTicks: 0 };
      let ticks = 0;
      while (car.speed < target) {
        const lifted = hold > 0 && ticks % (hold + 1) === hold;
        car = controlSpeed(car, lifted ? [] : ["throttle"], 1000);
        ticks++;
      }
      return ticks;
    };
    for (const target of [kmh(40), kmh(60), kmh(80)])
      for (const hold of [1, 2, 5, 10, 20, 30, 45])
        expect(ticksTo(target, hold)).toBeGreaterThanOrEqual(
          ticksTo(target, 0),
        );
    expect(ticksTo(kmh(60), 0)).toBe(250);
  });

  it("stops below 5 km/h", () => {
    const state = drive(
      level,
      [
        [0, "throttle", "press"],
        [18, "throttle", "release"],
      ],
      40,
    );
    expect(state.car.speed).toBe(0);
  });

  it("keeps rolling at exactly 5 km/h", () => {
    const from = startInLane(level, { speed: kmh(5) });
    expect(drive(level, [], 1, from).car.speed).toBe(kmh(5));
    const below = startInLane(level, { speed: kmh(5) - 1 });
    expect(drive(level, [], 1, below).car.speed).toBe(0);
  });
});

describe("coasting where a limit or a curve allows less than the top speed", () => {
  const ALLOWED = [30, 40, 50, 60, 80, 15, 25, 27, 35].map(kmh);

  it.each(ALLOWED)("never settles upward past %i", (allowed) => {
    for (let speed = 0; speed <= kmh(95); speed += 100) {
      const rest = settled(speed, allowed);
      if (rest > speed) expect(rest).toBeLessThanOrEqual(allowed);
      if (speed <= allowed + SPEEDING_MARGIN)
        expect(rest).toBeLessThanOrEqual(allowed);
      expect(cruiseTarget(speed, allowed)).toBeLessThanOrEqual(
        Math.max(speed, allowed),
      );
    }
  });

  it("settles down on a speed that is no multiple of ten from up to 4 km/h above it", () => {
    expect(settled(kmh(29), kmh(25))).toBe(kmh(25));
    expect(settled(kmh(26), kmh(25))).toBe(kmh(25));
    expect(settled(kmh(29) + 1, kmh(25))).toBe(kmh(29) + 1);
    expect(settled(kmh(19), kmh(15))).toBe(kmh(15));
    expect(settled(kmh(24), kmh(25))).toBe(kmh(20));
    expect(settled(kmh(25), kmh(25))).toBe(kmh(25));
  });

  it("is the same as before where nothing is in the way", () => {
    for (let speed = kmh(10); speed <= MAX_SPEED; speed += 100)
      expect(cruiseTarget(speed, MAX_SPEED)).toBe(
        cruiseTarget(speed, kmh(200)),
      );
  });

  it.each([
    [25, 21, 29],
    [15, 11, 19],
  ])(
    "brings no cargo fine inside a %i km/h curve from %i to %i km/h",
    (safeKmh, fromKmh, toKmh) => {
      const curved = patchSegment(level, 0, {
        curves: [{ from: 0, to: metres(1900), safeMkmh: kmh(safeKmh) }],
      });
      for (let speed = kmh(fromKmh); speed <= kmh(toKmh); speed += 100) {
        const from = startInLane(curved, { speed, pos: metres(10) });
        const state = drive(curved, [], 120, from);
        expect(codesOf(state)).toEqual([]);
        expect(state.car.speed).toBeLessThanOrEqual(kmh(safeKmh));
      }
    },
  );
});
