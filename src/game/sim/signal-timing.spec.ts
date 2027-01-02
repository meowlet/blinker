import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, roundabout } from "@/game/levels/src/fixtures";

import type { Command } from "./commands";
import type { Level } from "./level";
import type { RunState } from "./run-state";
import {
  bonusesOf,
  codesOf,
  drive,
  nearEndOf,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { SIGNAL_MIN_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());
const ring = buildLevel(roundabout());
const SPEED = kmh(25);
const LEFT = 1;

function signalThen(key: Command | null, at: number): ScriptEntry[] {
  return [
    [0, "signalLeft", "press"],
    ...(key ? [[at, key, "press"] as ScriptEntry] : []),
  ];
}

function changeLaneAt(tick: number): RunState {
  const from = startInLane(cross, { lane: 1, speed: SPEED, pos: metres(50) });
  const state = drive(cross, signalThen("laneLeft", tick), tick + 1, from);
  expect(state.car.laneChange).toMatchObject({ to: 0 });
  return state;
}

function crossLineAt(tick: number, level: Level, exit: number): RunState {
  const from = nearEndOf(level, 0, {
    lane: 1,
    back: SPEED * tick + 1,
    speed: SPEED,
    exit,
  });
  const before = drive(level, signalThen(null, 0), tick, from);
  expect(before.car.place.kind).toBe("segment");
  const state = drive(level, [], 1, before);
  expect(state.car.place.kind).toBe("connector");
  return state;
}

describe("an indicator switched on at tick 0", () => {
  const late = SIGNAL_MIN_TICKS - 1;

  it("is late for a lane change at tick 59 and in time at tick 60", () => {
    expect(changeLaneAt(late).penalties).toEqual([
      { code: "LATE_SIGNAL", tick: late },
    ]);
    expect(changeLaneAt(SIGNAL_MIN_TICKS).penalties).toEqual([]);
  });

  it("is late for a turn begun at tick 59 and in time at tick 60", () => {
    expect(crossLineAt(late, cross, LEFT).penalties).toEqual([
      { code: "LATE_SIGNAL", tick: late },
    ]);
    expect(codesOf(crossLineAt(SIGNAL_MIN_TICKS, cross, LEFT))).toEqual([]);
  });

  it("earns the roundabout bonus from tick 60, not at tick 59", () => {
    expect(bonusesOf(crossLineAt(late, ring, 0))).toEqual([]);
    expect(crossLineAt(SIGNAL_MIN_TICKS, ring, 0).bonuses).toEqual([
      { code: "ROUNDABOUT_SIGNAL", tick: SIGNAL_MIN_TICKS },
    ]);
  });
});
