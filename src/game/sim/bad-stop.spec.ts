import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { RunState } from "./run-state";
import { scoreRun } from "./score";
import {
  codesOf,
  drive,
  driveUntil,
  hold,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { CAR_LENGTH, LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const open = buildLevel(straightRoad());
const ROAD = open.start.segmentId;
const KERB_LANE = segmentOf(open, ROAD).lanes;
const FROM = metres(10);
const TO = metres(40);
const END = metres(60);
const INSIDE = metres(25);
const level = patchSegment(open, ROAD, {
  kerb: [
    { from: 0, to: FROM, noStopping: false },
    { from: FROM, to: TO, noStopping: true },
    { from: TO, to: END, noStopping: false },
    ...segmentOf(open, ROAD).kerb.slice(1),
  ],
});

function from(pos: number, speed = 0, lane = KERB_LANE, on = level): RunState {
  return startInLane(on, { lane, pos, speed });
}

function still(state: RunState): boolean {
  return state.car.speed === 0;
}

function stopAt(pos: number, lane = KERB_LANE, on = level): RunState {
  return drive(on, [], 1, from(pos, kmh(1), lane, on));
}

describe("standing on a kerb where stopping is barred", () => {
  it("is fined", () => {
    const end = stopAt(INSIDE);
    expect(end.car.speed).toBe(0);
    expect(codesOf(end)).toEqual(["BAD_STOP"]);
    expect(end.penalties[0]?.tick).toBe(0);
    expect(scoreRun(level, end).penaltyMs).toBe(10_000);
  });

  it("is fined once for one stop, however long it lasts", () => {
    expect(codesOf(drive(level, [], 1200, stopAt(INSIDE)))).toEqual([
      "BAD_STOP",
    ]);
  });

  it("is fined again for the next stop", () => {
    const first = stopAt(INSIDE);
    const script: ScriptEntry[] = [
      [first.tick, "throttle", "press"],
      [first.tick + 20, "throttle", "release"],
      [first.tick + 20, "brake", "press"],
    ];
    const moving = drive(level, script, 20, first);
    expect(moving.car.speed).toBeGreaterThan(0);
    expect(codesOf(moving)).toEqual(["BAD_STOP"]);
    const second = driveUntil(level, moving, still, script);
    expect(second.car.place.pos).toBeLessThan(TO);
    expect(codesOf(second)).toEqual(["BAD_STOP", "BAD_STOP"]);
  });

  it("is not fined on a kerb where stopping is allowed", () => {
    expect(codesOf(stopAt(TO + CAR_LENGTH))).toEqual([]);
    expect(codesOf(stopAt(FROM))).toEqual([]);
    expect(codesOf(stopAt(metres(5)))).toEqual([]);
  });

  it("is fined when only the tail of the car is left there", () => {
    expect(codesOf(stopAt(TO + CAR_LENGTH - 1))).toEqual(["BAD_STOP"]);
    expect(codesOf(stopAt(FROM + 1))).toEqual(["BAD_STOP"]);
  });

  it("is not fined for driving along it without stopping", () => {
    const end = driveUntil(
      level,
      from(metres(5), kmh(20)),
      (state) => state.car.place.pos > TO + CAR_LENGTH,
      hold("throttle"),
    );
    expect(codesOf(end)).toEqual([]);
  });

  it("is not fined in a lane beside it", () => {
    const end = stopAt(INSIDE, KERB_LANE - 1);
    expect(end.car.speed).toBe(0);
    expect(codesOf(drive(level, [], 300, end))).toEqual([]);
  });

  it("is not fined at the start, before the car has moved", () => {
    const start = { ...level, start: { segmentId: ROAD, pos: INSIDE } };
    const waiting = drive(start, [], 600, from(INSIDE, 0, KERB_LANE, start));
    expect(codesOf(waiting)).toEqual([]);
  });

  it("is not fined again for a pull-out that is called off", () => {
    const first = stopAt(INSIDE);
    const script: ScriptEntry[] = [
      [first.tick, "laneLeft", "press"],
      [first.tick + 30, "laneRight", "press"],
    ];
    const back = drive(level, script, LANE_CHANGE_TICKS + 10, first);
    expect(back.car).toMatchObject({
      laneChange: null,
      place: { lane: KERB_LANE },
    });
    expect(codesOf(back)).toEqual(["BAD_STOP", "NO_SIGNAL"]);
  });

  it("is fined for a car that stops halfway onto it", () => {
    const script: ScriptEntry[] = [
      [0, "laneRight", "press"],
      [0, "signalRight", "press"],
    ];
    const slow = from(INSIDE - metres(2), kmh(4), KERB_LANE - 1);
    const end = drive(level, script, 2, slow);
    expect(end.car.laneChange).toMatchObject({ to: KERB_LANE });
    expect(end.car.speed).toBe(0);
    expect(codesOf(end)).toContain("BAD_STOP");
    const settled = drive(level, script, LANE_CHANGE_TICKS, end);
    expect(codesOf(settled).filter((code) => code === "BAD_STOP")).toHaveLength(
      1,
    );
  });

  it("is fined where the car is stopped by the end of the kerb", () => {
    const ending: Level = patchSegment(open, ROAD, {
      kerb: [{ from: 0, to: TO, noStopping: true }],
    });
    const end = drive(
      ending,
      hold("throttle"),
      1200,
      from(INSIDE, 0, KERB_LANE, ending),
    );
    expect(end.car.place.pos).toBe(TO);
    expect(codesOf(end)).toEqual(["BAD_STOP"]);
  });
});
