import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { RunState } from "./run-state";
import { drive, startInLane, type ScriptEntry } from "./testing";
import {
  ACCEL,
  AUTO_STOP_DECEL,
  KERB_MAX_SPEED,
  LANE_CHANGE_TICKS,
} from "./tuning";
import { kmh, metres } from "./units";

const dry = buildLevel(straightRoad());
const wet: Level = { ...dry, grip: 700 };
const KERB_LANE = segmentOf(dry, dry.start.segmentId).lanes;
const HALF = LANE_CHANGE_TICKS / 2;

function speeds(
  level: Level,
  from: RunState,
  script: ScriptEntry[],
  ticks = LANE_CHANGE_TICKS,
) {
  const seen = [from.car.speed];
  let state = from;
  for (let n = 0; n < ticks; n++) {
    state = drive(level, n === 0 ? script : [], 1, state);
    seen.push(state.car.speed);
  }
  return seen;
}

describe("the kerb speed during a lane change", () => {
  const pullIn = (level: Level, ticks?: number) =>
    speeds(
      level,
      startInLane(level, {
        lane: KERB_LANE - 1,
        pos: level.goal.from - metres(20),
        speed: kmh(30),
      }),
      [[0, "laneRight", "press"]],
      ticks,
    );

  it("starts to ease a fast pull-in on the tick that brings the car half-way across", () => {
    const seen = pullIn(dry);
    expect(seen.slice(HALF - 2, HALF + 2)).toEqual([
      kmh(30),
      kmh(30),
      kmh(30) - AUTO_STOP_DECEL,
      kmh(30) - 2 * AUTO_STOP_DECEL,
    ]);
    expect(seen.at(-1)).toBe(22_560);
  });

  it("eases a fast pull-in at one rate all the way to the kerb speed, 11 ticks after the change", () => {
    const seen = pullIn(dry, LANE_CHANGE_TICKS + 13);
    const eased = seen.slice(HALF);
    const steps = eased.slice(1).map((speed, n) => (eased[n] ?? 0) - speed);
    const reached = seen.indexOf(KERB_MAX_SPEED);
    expect(reached).toBe(LANE_CHANGE_TICKS + 11);
    expect(steps.slice(0, reached - HALF - 1)).toEqual(
      Array.from({ length: reached - HALF - 1 }, () => AUTO_STOP_DECEL),
    );
    expect(seen.slice(reached)).toEqual([
      KERB_MAX_SPEED,
      KERB_MAX_SPEED,
      KERB_MAX_SPEED,
    ]);
  });

  it("has a 25 km/h pull-in at the kerb speed by the end of the change", () => {
    const from = startInLane(dry, {
      lane: KERB_LANE - 1,
      pos: dry.goal.from - metres(20),
      speed: kmh(25),
    });
    const seen = speeds(dry, from, [[0, "laneRight", "press"]]);
    expect(seen.at(-1)).toBe(KERB_MAX_SPEED);
  });

  it("eases more gently on a slippery road", () => {
    const seen = pullIn(wet);
    const easing = Math.floor((AUTO_STOP_DECEL * 700) / 1000);
    expect(easing).toBe(168);
    expect(seen.slice(HALF - 1, HALF + 2)).toEqual([
      kmh(30),
      kmh(30) - easing,
      kmh(30) - 2 * easing,
    ]);
  });

  it("lets a car that pulls out speed up from the tick that brings it half-way across", () => {
    const onKerb = startInLane(dry, {
      lane: KERB_LANE,
      pos: dry.start.pos,
      speed: KERB_MAX_SPEED,
    });
    const seen = speeds(
      dry,
      { ...onKerb, car: { ...onKerb.car, signal: "left", signalTicks: 100 } },
      [
        [0, "throttle", "press"],
        [0, "laneLeft", "press"],
      ],
    );
    expect(seen.slice(HALF - 2, HALF + 2)).toEqual([
      KERB_MAX_SPEED,
      KERB_MAX_SPEED,
      KERB_MAX_SPEED + ACCEL,
      KERB_MAX_SPEED + 2 * ACCEL,
    ]);
  });
});

describe("a car that stands inside the goal while it pulls out", () => {
  it("has not delivered", () => {
    const inGoal = startInLane(dry, {
      lane: KERB_LANE,
      pos: dry.goal.from + metres(5),
      speed: 0,
    });
    let state: RunState = {
      ...inGoal,
      car: { ...inGoal.car, signal: "left", signalTicks: 100 },
    };
    for (let n = 0; n < LANE_CHANGE_TICKS; n++) {
      state = drive(dry, n === 0 ? [[0, "laneLeft", "press"]] : [], 1, state);
      expect(state.status).toBe("running");
    }
    expect(state.car.laneChange).toBeNull();
    expect(state.car.place).toMatchObject({ lane: KERB_LANE - 1 });
    expect(drive(dry, [], 1, inGoal).status).toBe("delivered");
  });
});
