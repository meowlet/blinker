import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { scoreRun } from "./score";
import { step, TIMEOUT_PARS } from "./step";
import {
  codesOf,
  drive,
  driveUntil,
  hold,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { CRUISE_SNAP, KERB_MAX_SPEED, LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad());
const ROAD = level.start.segmentId;
const KERB_LANE = segmentOf(level, ROAD).lanes;
const { goal } = level;
const MIDDLE = Math.floor((goal.from + goal.to) / 2);
const BRAKE = hold("brake");

type Start = { lane?: number; pos: number; speed?: number; on?: Level };

function from(o: Start): RunState {
  return startInLane(o.on ?? level, {
    lane: o.lane ?? KERB_LANE,
    pos: o.pos,
    speed: o.speed ?? 0,
  });
}

function stopped(state: RunState): boolean {
  return state.car.speed === 0 || state.status !== "running";
}

function stopAt(pos: number, o: Omit<Start, "pos"> = {}): RunState {
  const on = o.on ?? level;
  const rolling = from({ ...o, pos, speed: kmh(1) });
  return driveUntil(on, rolling, stopped);
}

describe("the start of a run", () => {
  it("has the car standing on the kerb", () => {
    expect(initialState(level).car).toMatchObject({
      speed: 0,
      place: { lane: KERB_LANE, pos: level.start.pos },
    });
  });

  it("lets the car pull out with a signal and fines it without one", () => {
    const signalled: ScriptEntry[] = [
      [0, "signalLeft", "press"],
      [60, "laneLeft", "press"],
    ];
    const out = drive(level, signalled, 160, initialState(level));
    expect(codesOf(out)).toEqual([]);
    expect(out.car.place).toMatchObject({ lane: KERB_LANE - 1 });
    const blind = drive(
      level,
      [[0, "laneLeft", "press"]],
      1,
      initialState(level),
    );
    expect(codesOf(blind)).toEqual(["NO_SIGNAL"]);
  });
});

describe("the speed on a kerb", () => {
  it("never passes 20 km/h under full throttle", () => {
    let state = initialState(level);
    let fastest = 0;
    for (let n = 0; n < 600; n++) {
      state = drive(level, hold("throttle"), 1, state);
      fastest = Math.max(fastest, state.car.speed);
    }
    expect(fastest).toBe(KERB_MAX_SPEED);
    expect(KERB_MAX_SPEED).toBe(kmh(20));
  });

  it("comes down smoothly for a car that pulls in fast", () => {
    const fast = from({
      lane: KERB_LANE - 1,
      pos: goal.from - metres(20),
      speed: kmh(30),
    });
    let state = drive(level, [[0, "laneRight", "press"]], 1, fast);
    expect(state.car.laneChange).toMatchObject({ to: KERB_LANE });
    let steepest = 0;
    for (let n = 0; n < 200; n++) {
      const next = drive(level, [], 1, state);
      steepest = Math.max(steepest, state.car.speed - next.car.speed);
      if (next.tick < LANE_CHANGE_TICKS / 2)
        expect(next.car.speed).toBe(kmh(30));
      state = next;
    }
    expect(steepest).toBeLessThanOrEqual(CRUISE_SNAP);
    expect(steepest).toBeGreaterThan(0);
    expect(state.car.speed).toBe(KERB_MAX_SPEED);
  });

  it("lets go once a car that pulls out is nearer the lane", () => {
    const script: ScriptEntry[] = [
      [0, "throttle", "press"],
      [0, "laneLeft", "press"],
    ];
    const half = drive(
      level,
      script,
      LANE_CHANGE_TICKS / 2,
      initialState(level),
    );
    expect(half.car.speed).toBeLessThanOrEqual(KERB_MAX_SPEED);
    const out = drive(
      level,
      script,
      LANE_CHANGE_TICKS + 200,
      initialState(level),
    );
    expect(out.car.speed).toBeGreaterThan(KERB_MAX_SPEED);
  });

  it("does not hold a car in a lane beside the kerb", () => {
    const state = drive(
      level,
      [],
      60,
      from({ lane: KERB_LANE - 1, pos: goal.from, speed: kmh(50) }),
    );
    expect(state.car.speed).toBe(kmh(50));
  });
});

describe("a delivery", () => {
  it("is made by standing on the kerb inside the goal", () => {
    const end = stopAt(MIDDLE);
    expect(end.status).toBe("delivered");
    expect(end.car.speed).toBe(0);
    expect(scoreRun(level, end)).toMatchObject({
      status: "delivered",
      stars: 3,
    });
  });

  it("counts the first and the last position of the goal", () => {
    expect(stopAt(goal.from).status).toBe("delivered");
    expect(stopAt(goal.to).status).toBe("delivered");
    expect(stopAt(goal.from - 1).status).toBe("running");
    expect(stopAt(goal.to + 1).status).toBe("running");
  });

  it("is not made by standing in a lane beside the goal", () => {
    const end = stopAt(MIDDLE, { lane: KERB_LANE - 1 });
    expect(end.car.speed).toBe(0);
    expect(drive(level, [], 300, end).status).toBe("running");
  });

  it("is not made while the car still rolls", () => {
    const rolling = from({ pos: goal.from - metres(2), speed: kmh(10) });
    const inside = drive(level, hold("throttle"), 120, rolling);
    expect(inside.car.place.pos).toBeGreaterThan(goal.from);
    expect(inside.car.place.pos).toBeLessThan(goal.to);
    expect(inside.status).toBe("running");
    const through = driveUntil(
      level,
      inside,
      (s) => s.car.place.pos > goal.to,
      hold("throttle"),
    );
    expect(through.status).toBe("running");
  });

  it("waits until a car that pulls in has left its lane", () => {
    const slow = from({
      lane: KERB_LANE - 1,
      pos: MIDDLE - metres(1),
      speed: kmh(6),
    });
    const script: ScriptEntry[] = [
      [0, "laneRight", "press"],
      [0, "brake", "press"],
    ];
    const still = driveUntil(level, slow, (s) => s.car.speed === 0, script);
    expect(still.car.laneChange).not.toBeNull();
    expect(still.status).toBe("running");
    const settled = driveUntil(
      level,
      still,
      (s) => s.status !== "running",
      [],
      200,
    );
    expect(settled.status).toBe("delivered");
    expect(settled.car.laneChange).toBeNull();
    expect(settled.tick).toBe(LANE_CHANGE_TICKS);
  });

  it("is not made on another segment at the same position", () => {
    const elsewhere = {
      ...level,
      goal: { ...goal, segmentId: segmentOf(level, ROAD).oppositeId ?? -1 },
    };
    expect(stopAt(MIDDLE, { on: elsewhere }).status).toBe("running");
  });

  it("ends the run: later steps return the same state", () => {
    const end = stopAt(MIDDLE);
    expect(step(level, end, [])).toBe(end);
    expect(
      step(level, end, [
        { tick: end.tick, command: "throttle", kind: "press" },
      ]),
    ).toBe(end);
  });

  it("keeps a penalty earned on the tick it is made", () => {
    const rolling = from({ pos: MIDDLE, speed: kmh(0.5) });
    const end = drive(level, [[0, "emergencyBrake", "press"]], 1, rolling);
    expect(end.status).toBe("delivered");
    expect(codesOf(end)).toEqual(["CARGO_EMERGENCY"]);
    expect(scoreRun(level, end).stars).toBe(2);
  });
});

describe("the time limit", () => {
  const last = level.parTicks * TIMEOUT_PARS;

  it("ends the run of a car that never moves", () => {
    const idle = drive(level, [], last, initialState(level));
    expect(idle.status).toBe("timedOut");
    expect(idle.tick).toBe(last);
    expect(scoreRun(level, idle).stars).toBe(0);
    expect(step(level, idle, [])).toBe(idle);
    expect(drive(level, [], last - 1, initialState(level)).status).toBe(
      "running",
    );
  });

  it("loses to a delivery made on the last tick", () => {
    const rolling = {
      ...from({ pos: MIDDLE, speed: kmh(0.5) }),
      tick: last - 1,
    };
    const end = drive(level, BRAKE, 1, rolling);
    expect(end.tick).toBe(last);
    expect(end.status).toBe("delivered");
    expect(scoreRun(level, end).stars).toBe(1);
  });
});
