import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  roundabout,
  straightRoad,
} from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  driveUntil,
  nearEndOf,
  onSegment,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ limitKmh: 90 }));
const curve = (fromM: number, toM: number, safeKmh = 40) => ({
  from: metres(fromM),
  to: metres(toM),
  safeMkmh: kmh(safeKmh),
});
const bend = patchSegment(road, 0, { curves: [curve(200, 300)] });
const bends = patchSegment(road, 0, {
  curves: [curve(200, 300), curve(300, 350), curve(500, 600)],
});

function startAt(speedKmh: number, level: Level = road): RunState {
  return startInLane(level, { speed: kmh(speedKmh), pos: metres(150) });
}

function through(
  level: Level,
  speedKmh: number,
  script: ScriptEntry[] = [],
  toM = 700,
): RunState {
  return driveUntil(
    level,
    startAt(speedKmh, level),
    (s) => s.car.place.pos >= metres(toM) || s.car.speed === 0,
    script,
  );
}

describe("CARGO_CURVE on a bend of a segment", () => {
  it("is given once to a car above the safe speed", () => {
    const state = through(bend, 50);
    expect(codesOf(state)).toEqual(["CARGO_CURVE"]);
    expect(state.penalties[0]?.tick).toBe(Math.ceil(metres(50) / kmh(50)) - 1);
  });

  it("is not given at the safe speed, nor outside the bend", () => {
    expect(codesOf(through(bend, 40))).toEqual([]);
    expect(codesOf(through(road, 50))).toEqual([]);
  });

  it("uses a safe speed that shrinks with the grip of the level", () => {
    const wet = { ...bend, grip: 700 };
    expect(codesOf(through(wet, 30))).toEqual(["CARGO_CURVE"]);
    expect(codesOf(through(wet, 25))).toEqual([]);
  });

  it("is given once for each bend, touching or apart", () => {
    expect(codesOf(through(bends, 50))).toEqual([
      "CARGO_CURVE",
      "CARGO_CURVE",
      "CARGO_CURVE",
    ]);
  });

  it("is given once to a car that slows down and speeds up again in one bend", () => {
    const state = through(bend, 50, [
      [230, "brake", "press"],
      [290, "brake", "release"],
      [290, "throttle", "press"],
      [410, "throttle", "release"],
    ]);
    expect(state.penalties).toEqual([{ code: "CARGO_CURVE", tick: 215 }]);
    const slowed = drive(bend, [[230, "brake", "press"]], 290, startAt(50));
    expect(slowed.car.speed).toBeLessThan(kmh(40));
    expect(slowed.car.place.pos).toBeLessThan(metres(300));
    expect(state.car.speed).toBeGreaterThan(kmh(40));
  });

  it("is given to a car that only speeds up inside the bend", () => {
    const state = through(bend, 40, [
      [300, "throttle", "press"],
      [340, "throttle", "release"],
    ]);
    expect(state.penalties).toEqual([{ code: "CARGO_CURVE", tick: 300 }]);
  });
});

describe("CARGO_CURVE on a connector", () => {
  const cross = buildLevel(crossroads());
  const left = (speedKmh: number): RunState => {
    const from = nearEndOf(cross, 0, {
      speed: kmh(speedKmh),
      exit: 1,
      signal: "left",
      signalTicks: 80,
    });
    return driveUntil(cross, drive(cross, [], 1, from), (s) => onSegment(s));
  };

  it("is given once to a car above the safe speed of the turn", () => {
    expect(left(40).penalties).toEqual([{ code: "CARGO_CURVE", tick: 0 }]);
  });

  it("is not given at the safe speed", () => {
    expect(codesOf(left(30))).toEqual([]);
    expect(codesOf(left(25))).toEqual([]);
  });

  it("is given again on the arc after the connector into a roundabout", () => {
    const ring = buildLevel(roundabout());
    const enter = (speedKmh: number): RunState => {
      const from = nearEndOf(ring, 0, { speed: kmh(speedKmh), exit: 0 });
      return driveUntil(ring, from, (s) => onSegment(s, 8));
    };
    expect(codesOf(enter(30))).toEqual(["CARGO_CURVE", "CARGO_CURVE"]);
    expect(codesOf(enter(20))).toEqual([]);
  });
});

describe("CARGO_EMERGENCY", () => {
  const moving = (speedKmh: number) =>
    startInLane(road, { speed: kmh(speedKmh), pos: metres(100) });
  const stop = (script: ScriptEntry[], speedKmh = 50, ticks = 200) =>
    drive(road, script, ticks, moving(speedKmh));

  it("is given once for an emergency stop, however long the key is held", () => {
    const state = stop([[0, "emergencyBrake", "press"]]);
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([{ code: "CARGO_EMERGENCY", tick: 0 }]);
  });

  it("is not given for a stop on the brake pedal", () => {
    const state = stop([[0, "brake", "press"]]);
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([]);
  });

  it("is not given when the key goes down on a car standing still", () => {
    const state = stop(
      [
        [0, "emergencyBrake", "press"],
        [5, "throttle", "press"],
      ],
      0,
    );
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([]);
  });

  it("is given again for each new press on a moving car", () => {
    const state = stop([
      [0, "emergencyBrake", "press"],
      [3, "emergencyBrake", "release"],
      [10, "emergencyBrake", "press"],
      [11, "emergencyBrake", "press"],
    ]);
    expect(codesOf(state)).toEqual(["CARGO_EMERGENCY", "CARGO_EMERGENCY"]);
  });

  it("is given for a tap that goes down and up in one tick", () => {
    const state = stop(
      [
        [0, "emergencyBrake", "press"],
        [0, "emergencyBrake", "release"],
      ],
      50,
      5,
    );
    expect(codesOf(state)).toEqual(["CARGO_EMERGENCY"]);
    expect(state.car.speed).toBe(kmh(50));
  });
});
