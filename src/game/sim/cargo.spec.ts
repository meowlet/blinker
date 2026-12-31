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
import { CARGO_CURVE_GRACE_TICKS, SPEEDING_MARGIN } from "./tuning";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ limitKmh: 90 }));
const curve = (fromM: number, toM: number, safeKmh = 40) => ({
  from: metres(fromM),
  to: metres(toM),
  safeMkmh: kmh(safeKmh),
});
const bend = patchSegment(road, 0, { curves: [curve(200, 300)] });
const long = patchSegment(road, 0, { curves: [curve(200, 900)] });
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
  it("is given once to a car above the safe speed and its margin", () => {
    const state = through(bend, 50);
    expect(codesOf(state)).toEqual(["CARGO_CURVE"]);
    expect(state.penalties[0]?.tick).toBe(
      Math.ceil(metres(50) / kmh(50)) - 1 + CARGO_CURVE_GRACE_TICKS - 1,
    );
    expect(codesOf(through(bend, 44.001))).toEqual(["CARGO_CURVE"]);
  });

  it("is not given within the margin, nor outside the bend", () => {
    expect(SPEEDING_MARGIN).toBe(kmh(4));
    expect(codesOf(through(bend, 44))).toEqual([]);
    expect(codesOf(through(bend, 40))).toEqual([]);
    expect(codesOf(through(road, 50))).toEqual([]);
  });

  it("takes 24 ticks in a row above the safe speed, to the last unit of the bend", () => {
    const end = metres(300);
    const last = (ticks: number, off = 0) =>
      drive(
        bend,
        [],
        ticks + 5,
        startInLane(bend, { speed: kmh(50), pos: end - ticks * kmh(50) + off }),
      );
    expect(CARGO_CURVE_GRACE_TICKS).toBe(24);
    expect(last(24).penalties).toEqual([{ code: "CARGO_CURVE", tick: 23 }]);
    expect(codesOf(last(24, 1))).toEqual([]);
    expect(codesOf(last(23))).toEqual([]);
  });

  it("forgives a moment above the safe speed that ends within 23 ticks", () => {
    const braked = (at: number) => {
      const script: ScriptEntry[] = [[at, "brake", "press"]];
      let state = startInLane(long, { speed: kmh(45), pos: metres(250) });
      let over = 0;
      while (state.car.speed > 0) {
        state = drive(long, script, 1, state);
        if (state.car.speed > kmh(44)) over++;
      }
      return { over, codes: codesOf(state) };
    };
    const runs = Array.from({ length: 12 }, (_, at) => braked(at + 12));
    expect(runs.find(({ over }) => over === 23)?.codes).toEqual([]);
    expect(runs.find(({ over }) => over === 24)?.codes).toEqual([
      "CARGO_CURVE",
    ]);
  });

  it("uses a safe speed that shrinks with the grip of the level", () => {
    const wet = { ...bend, grip: 700 };
    expect(codesOf(through(wet, 35))).toEqual(["CARGO_CURVE"]);
    expect(codesOf(through(wet, 32))).toEqual([]);
    expect(codesOf(through(bend, 35))).toEqual([]);
  });

  it("is given once for bends that touch, and again for a bend further on", () => {
    const touching = patchSegment(road, 0, {
      curves: [curve(200, 300), curve(300, 350)],
    });
    expect(codesOf(through(touching, 50))).toEqual(["CARGO_CURVE"]);
    expect(codesOf(through(bends, 50))).toEqual(["CARGO_CURVE", "CARGO_CURVE"]);
  });

  it("is given again to a car that slows to a safe speed and speeds up in the same bend", () => {
    const script: ScriptEntry[] = [
      [230, "brake", "press"],
      [290, "brake", "release"],
      [290, "throttle", "press"],
      [410, "throttle", "release"],
    ];
    const slowed = drive(bend, script, 290, startAt(50, bend));
    expect(slowed.car.speed).toBeLessThan(kmh(44));
    expect(slowed.car.place.pos).toBeLessThan(metres(300));
    const state = through(bend, 50, script);
    expect(codesOf(state)).toEqual(["CARGO_CURVE", "CARGO_CURVE"]);
    expect(state.penalties[0]?.tick).toBe(238);
    expect(state.penalties[1]?.tick).toBeGreaterThan(290);
  });

  it("is given to a car that only speeds up inside the bend", () => {
    const state = through(bend, 40, [
      [300, "throttle", "press"],
      [340, "throttle", "release"],
    ]);
    expect(state.penalties).toEqual([{ code: "CARGO_CURVE", tick: 343 }]);
  });
});

describe("CARGO_CURVE at a junction", () => {
  const cross = buildLevel(crossroads());
  const take = (
    exit: number,
    speed: number,
    signal: "off" | "left",
  ): RunState => {
    const from = nearEndOf(cross, 0, { speed, exit, signal, signalTicks: 80 });
    return driveUntil(cross, drive(cross, [], 1, from), (s) => onSegment(s));
  };

  it("is given once to a car above the safe speed of the turn and its margin", () => {
    expect(take(1, kmh(40), "left").penalties).toEqual([
      { code: "CARGO_CURVE", tick: CARGO_CURVE_GRACE_TICKS - 1 },
    ]);
    expect(codesOf(take(1, kmh(34) + 1, "left"))).toEqual(["CARGO_CURVE"]);
  });

  it("is not given within the margin", () => {
    expect(codesOf(take(1, kmh(34), "left"))).toEqual([]);
    expect(codesOf(take(1, kmh(30), "left"))).toEqual([]);
  });

  it("lets a car go straight on at any speed the limit allows", () => {
    expect(codesOf(take(2, kmh(54), "off"))).toEqual([]);
    expect(codesOf(take(2, kmh(54) + 1, "off"))).toEqual(["CARGO_CURVE"]);
  });
});

describe("CARGO_CURVE on a roundabout", () => {
  const ring = buildLevel(roundabout());
  const SECOND_ARC = 9;
  const round = (script: ScriptEntry[], speedKmh: number): RunState => {
    const from = nearEndOf(ring, 0, { speed: kmh(speedKmh), exit: 0 });
    return driveUntil(ring, from, (s) => onSegment(s, SECOND_ARC), script);
  };

  it("is given once for a steady pass above the safe speed", () => {
    expect(codesOf(round([], 35))).toEqual(["CARGO_CURVE"]);
  });

  it("is not given at a safe speed", () => {
    expect(codesOf(round([], 25))).toEqual([]);
  });

  it("is given again after the car has slowed to a safe speed in between", () => {
    const script: ScriptEntry[] = [
      [20, "brake", "press"],
      [70, "brake", "release"],
      [70, "throttle", "press"],
      [170, "throttle", "release"],
    ];
    const state = round(script, 35);
    expect(codesOf(state)).toEqual(["CARGO_CURVE", "CARGO_CURVE"]);
    expect(state.penalties[1]?.tick).toBeGreaterThan(70);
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
