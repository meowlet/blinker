import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { junctionOf, segmentOf } from "./level";
import { lightAt } from "./lights";
import { initialState, type Car, type RunState } from "./run-state";
import { stopDistance } from "./speed";
import { codesOf, drive, driveUntil, nearEndOf, onSegment } from "./testing";
import { YELLOW_REACTION_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const junction = junctionOf(lit, 0);
const SOUTH = 0;
const STRAIGHT = 2;
const ONSET = seconds(8);
const RED = seconds(11);
const CYCLE = seconds(22);
const LIMIT_AT_50 =
  stopDistance(kmh(50), lit.grip) + kmh(50) * YELLOW_REACTION_TICKS;

type Approach = { tick: number; back: number; kmh: number } & Partial<Car>;

function approach({ tick, back, kmh: speed, ...car }: Approach): RunState {
  const state = nearEndOf(lit, SOUTH, {
    ...car,
    back,
    speed: kmh(speed),
    exit: STRAIGHT,
  });
  return { ...state, tick };
}

function crossOnYellow(o: { distanceAtOnsetM: number; kmh: number }): RunState {
  const lead = 10;
  const back = metres(o.distanceAtOnsetM) + lead * kmh(o.kmh);
  const from = approach({ tick: ONSET - lead, back, kmh: o.kmh });
  const entered = driveUntil(lit, from, (s) => !onSegment(s));
  expect(lightAt(junction, SOUTH, entered.tick - 1)).toBe("yellow");
  return entered;
}

function flagAfter(ticks: number, from: RunState): boolean | null {
  return drive(lit, [], ticks, from).car.couldStopOnYellow;
}

describe("crossing on yellow", () => {
  it("is YELLOW_LIGHT from 40 m at 50 km/h, where 24 m is enough to stop", () => {
    const entered = crossOnYellow({ distanceAtOnsetM: 40, kmh: 50 });
    expect(codesOf(entered)).toEqual(["YELLOW_LIGHT"]);
  });

  it("is free from 15 m at 50 km/h, too close to stop", () => {
    expect(codesOf(crossOnYellow({ distanceAtOnsetM: 15, kmh: 50 }))).toEqual(
      [],
    );
  });

  it("is free at 35 m for 90 km/h and penalised at 35 m for 50 km/h", () => {
    expect(codesOf(crossOnYellow({ distanceAtOnsetM: 35, kmh: 50 }))).toEqual([
      "YELLOW_LIGHT",
    ]);
    expect(
      codesOf(crossOnYellow({ distanceAtOnsetM: 35, kmh: 90 })).filter((code) =>
        code.endsWith("_LIGHT"),
      ),
    ).toEqual([]);
  });
});

describe("couldStopOnYellow", () => {
  it("starts as null and stays null under green", () => {
    expect(initialState(lit).car.couldStopOnYellow).toBeNull();
    const cruising = approach({ tick: 0, back: metres(100), kmh: 25 });
    expect(flagAfter(60, cruising)).toBeNull();
    expect(flagAfter(ONSET, cruising)).toBeNull();
  });

  it("compares the stopping distance plus a reaction margin with the room left before this tick's move", () => {
    expect(LIMIT_AT_50).toBe(5_208_333 + 45 * 50_000);
    const exact = approach({ tick: ONSET, back: LIMIT_AT_50, kmh: 50 });
    expect(flagAfter(1, exact)).toBe(true);
    const short = approach({ tick: ONSET, back: LIMIT_AT_50 - 1, kmh: 50 });
    expect(flagAfter(1, short)).toBe(false);
  });

  it("reads the speed before this tick's throttle or brake", () => {
    const from = approach({ tick: ONSET, back: LIMIT_AT_50 - 1, kmh: 50 });
    const braking = drive(lit, [[ONSET, "brake", "press"]], 1, from);
    expect(braking.car.speed).toBeLessThan(kmh(50));
    expect(braking.car.couldStopOnYellow).toBe(false);
  });

  it("is decided once, at the first yellow tick, and kept through red", () => {
    const far = approach({ tick: ONSET - 1, back: metres(100), kmh: 0 });
    expect(flagAfter(1, far)).toBeNull();
    expect(flagAfter(2, far)).toBe(true);
    const close = approach({ tick: ONSET, back: LIMIT_AT_50 - 1, kmh: 50 });
    const braked = drive(lit, [[ONSET, "emergencyBrake", "press"]], 120, close);
    expect(braked.car.speed).toBe(0);
    expect(onSegment(braked, SOUTH)).toBe(true);
    expect(braked.car.couldStopOnYellow).toBe(false);
    expect(flagAfter(RED - ONSET + 60, far)).toBe(true);
  });

  it("returns to null when the light is green again", () => {
    const parked = approach({ tick: ONSET, back: metres(100), kmh: 0 });
    expect(flagAfter(CYCLE - ONSET, parked)).toBe(true);
    expect(flagAfter(CYCLE - ONSET + 1, parked)).toBeNull();
    expect(flagAfter(CYCLE + 1, parked)).toBe(true);
  });

  it("returns to null when the car crosses the line", () => {
    const from = approach({ tick: ONSET, back: metres(15), kmh: 50 });
    expect(flagAfter(1, from)).toBe(false);
    const entered = driveUntil(lit, from, (s) => !onSegment(s));
    expect(entered.car.couldStopOnYellow).toBeNull();
    const beyond = driveUntil(lit, entered, (s) => onSegment(s));
    expect(beyond.car.couldStopOnYellow).toBeNull();
  });

  it("is judged on its first tick on the segment for a car that arrives on yellow", () => {
    const late = approach({ tick: ONSET + 6, back: metres(40), kmh: 50 });
    expect(late.car.couldStopOnYellow).toBeNull();
    expect(flagAfter(1, late)).toBe(true);
    const entered = driveUntil(lit, late, (s) => !onSegment(s));
    expect(lightAt(junction, SOUTH, entered.tick - 1)).toBe("yellow");
    expect(codesOf(entered)).toEqual(["YELLOW_LIGHT"]);
    const tooLate = approach({ tick: ONSET + 6, back: metres(15), kmh: 50 });
    const through = driveUntil(lit, tooLate, (s) => !onSegment(s));
    expect(codesOf(through)).toEqual([]);
  });

  it("stays null for a car that arrives on red", () => {
    const waiting = approach({ tick: RED, back: metres(40), kmh: 0 });
    expect(flagAfter(1, waiting)).toBeNull();
    expect(flagAfter(CYCLE - RED, waiting)).toBeNull();
  });

  it("is judged by distance alone on the kerb and during a lane change", () => {
    const kerb = segmentOf(lit, SOUTH).lanes;
    const onKerb = approach({ tick: ONSET, back: metres(40), kmh: 0 });
    const parked = {
      ...onKerb,
      car: { ...onKerb.car, place: { ...onKerb.car.place, lane: kerb } },
    };
    expect(flagAfter(1, parked)).toBe(true);
    const changing = approach({
      tick: ONSET,
      back: metres(15),
      kmh: 50,
      laneChange: { to: 1, ticksLeft: 80, solidCrossed: false },
    });
    expect(flagAfter(1, changing)).toBe(false);
  });

  it("leaves a driver who brakes 20 ticks after the onset room to stop before the line", () => {
    for (const speed of [10, 20, 30, 50]) {
      const back =
        stopDistance(kmh(speed), lit.grip) + kmh(speed) * YELLOW_REACTION_TICKS;
      const from = approach({ tick: ONSET, back, kmh: speed });
      expect(flagAfter(1, from)).toBe(true);
      const stopped = drive(
        lit,
        [[ONSET + 20, "brake", "press"]],
        RED - ONSET + 120,
        from,
      );
      expect(stopped.car.speed).toBe(0);
      expect(onSegment(stopped, SOUTH)).toBe(true);
      expect(stopped.penalties).toEqual([]);
    }
  });
});
