import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  driveUntil,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import {
  CARGO_CURVE_GRACE_TICKS,
  CARGO_CURVE_REPEAT_TICKS,
  SPEEDING_MARGIN,
} from "./tuning";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ limitKmh: 90 }));
const curve = (fromM: number, toM: number, safeKmh = 40) => ({
  from: metres(fromM),
  to: metres(toM),
  safeMkmh: kmh(safeKmh),
});
const bend = patchSegment(road, 0, { curves: [curve(200, 300)] });
const short = patchSegment(road, 0, { curves: [curve(200, 220)] });
const long = patchSegment(road, 0, { curves: [curve(200, 900)] });
const bends = patchSegment(road, 0, {
  curves: [curve(200, 210), curve(210, 220), curve(500, 520)],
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
  it("is given once to a car above the safe speed and its margin in a short bend", () => {
    const state = through(short, 50);
    expect(codesOf(state)).toEqual(["CARGO_CURVE"]);
    expect(state.penalties[0]?.tick).toBe(
      Math.ceil(metres(50) / kmh(50)) - 1 + CARGO_CURVE_GRACE_TICKS - 1,
    );
    expect(codesOf(through(short, 44.001))).toEqual(["CARGO_CURVE"]);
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

  it("is given again when 120 more ticks above the safe speed have passed, not one tick sooner", () => {
    const inside = (ticks: number) =>
      drive(
        long,
        [],
        ticks,
        startInLane(long, { speed: kmh(50), pos: metres(250) }),
      ).penalties;
    expect(CARGO_CURVE_REPEAT_TICKS).toBe(120);
    expect(inside(24 + 119)).toEqual([{ code: "CARGO_CURVE", tick: 23 }]);
    expect(inside(24 + 120)).toEqual([
      { code: "CARGO_CURVE", tick: 23 },
      { code: "CARGO_CURVE", tick: 143 },
    ]);
    expect(inside(24 + 240).map((penalty) => penalty.tick)).toEqual([
      23, 143, 263,
    ]);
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
    const wet = { ...short, grip: 700 };
    expect(codesOf(through(wet, 35))).toEqual(["CARGO_CURVE"]);
    expect(codesOf(through(wet, 32))).toEqual([]);
    expect(codesOf(through(bend, 35))).toEqual([]);
  });

  it("is given once for bends that touch, and again for a bend further on", () => {
    const touching = patchSegment(road, 0, {
      curves: [curve(200, 210), curve(210, 220)],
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
    const [first, second] = state.penalties.map((penalty) => penalty.tick);
    expect(new Set(codesOf(state))).toEqual(new Set(["CARGO_CURVE"]));
    expect(first).toBe(238);
    expect(second).toBeGreaterThan(290);
    expect(((second ?? 0) - 238) % CARGO_CURVE_REPEAT_TICKS).not.toBe(0);
  });

  it("is given to a car that only speeds up inside the bend", () => {
    const state = through(bend, 40, [
      [300, "throttle", "press"],
      [340, "throttle", "release"],
    ]);
    expect(state.penalties.slice(0, 2)).toEqual([
      { code: "CARGO_CURVE", tick: 343 },
      { code: "CARGO_CURVE", tick: 343 + CARGO_CURVE_REPEAT_TICKS },
    ]);
  });
});
