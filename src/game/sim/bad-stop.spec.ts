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
import { BAD_STOP_TICKS, CAR_LENGTH, LANE_CHANGE_TICKS } from "./tuning";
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
  const state = startInLane(on, { lane, pos, speed });
  return { ...state, car: { ...state.car, barredTicks: 0 } };
}

function stopAt(pos: number, lane = KERB_LANE, on = level): RunState {
  return drive(on, [], 1, from(pos, kmh(1), lane, on));
}

function standAt(pos: number, lane = KERB_LANE, on = level): RunState {
  return drive(on, [], BAD_STOP_TICKS, from(pos, kmh(1), lane, on));
}

describe("standing on a kerb where stopping is barred", () => {
  it("is fined after a second", () => {
    expect(BAD_STOP_TICKS).toBe(60);
    const end = standAt(INSIDE);
    expect(end.car.speed).toBe(0);
    expect(codesOf(end)).toEqual(["BAD_STOP"]);
    expect(end.penalties[0]?.tick).toBe(BAD_STOP_TICKS - 1);
    expect(scoreRun(level, end).penaltyMs).toBe(10_000);
  });

  it("is not fined for 59 ticks at a standstill", () => {
    const end = drive(level, [], BAD_STOP_TICKS - 1, from(INSIDE, kmh(1)));
    expect(end.car.speed).toBe(0);
    expect(codesOf(end)).toEqual([]);
    const away = driveUntil(
      level,
      end,
      (state) => state.car.place.pos > TO + CAR_LENGTH,
      [[end.tick, "throttle", "press"]],
    );
    expect(codesOf(away)).toEqual([]);
  });

  it("is fined once for one stop, however long it lasts", () => {
    expect(codesOf(drive(level, [], 1200, stopAt(INSIDE)))).toEqual([
      "BAD_STOP",
    ]);
  });

  it("is fined once for a car that keeps nudging forward inside the zone", () => {
    const taps: ScriptEntry[] = [];
    for (let at = 0; at < 1080; at += 45)
      taps.push([at, "throttle", "press"], [at + 2, "throttle", "release"]);
    const end = drive(level, taps, 1080, from(FROM + metres(6)));
    expect(end.car.place.pos).toBeGreaterThan(FROM + metres(6));
    expect(end.car.place.pos).toBeLessThan(TO);
    expect(codesOf(end)).toEqual(["BAD_STOP"]);
  });

  it("adds up the standing of one visit across the nudges", () => {
    const first = stopAt(INSIDE);
    const script: ScriptEntry[] = [
      [first.tick + 30, "throttle", "press"],
      [first.tick + 32, "throttle", "release"],
    ];
    const nudged = drive(level, script, 80, first);
    expect(nudged.car.place.pos).toBeGreaterThan(first.car.place.pos);
    expect(codesOf(nudged)).toEqual(["BAD_STOP"]);
  });

  it("is fined again on the next visit to the zone", () => {
    const first = standAt(INSIDE);
    const left = { ...first, car: { ...first.car, speed: kmh(1) } };
    const outside = drive(level, [], 1, {
      ...left,
      car: {
        ...left.car,
        place: { ...left.car.place, pos: TO + CAR_LENGTH + metres(1) },
      },
    });
    expect(outside.car.barredTicks).toBe(0);
    const back = drive(level, [], BAD_STOP_TICKS, {
      ...outside,
      car: {
        ...outside.car,
        speed: kmh(1),
        place: { ...outside.car.place, pos: INSIDE },
      },
    });
    expect(codesOf(back)).toEqual(["BAD_STOP", "BAD_STOP"]);
  });

  it("is not fined on a kerb where stopping is allowed", () => {
    expect(codesOf(standAt(TO + CAR_LENGTH))).toEqual([]);
    expect(codesOf(standAt(FROM))).toEqual([]);
    expect(codesOf(standAt(metres(5)))).toEqual([]);
  });

  it("is fined when only the tail of the car is left there", () => {
    expect(codesOf(standAt(TO + CAR_LENGTH - 1))).toEqual(["BAD_STOP"]);
    expect(codesOf(standAt(FROM + 1))).toEqual(["BAD_STOP"]);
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

  it("is not fined at the start, before the car has left the zone once", () => {
    const start = { ...level, start: { segmentId: ROAD, pos: INSIDE } };
    const waiting = drive(
      start,
      [],
      600,
      startInLane(start, { lane: KERB_LANE, pos: INSIDE, speed: 0 }),
    );
    expect(codesOf(waiting)).toEqual([]);
  });

  it("is not fined again for a pull-out that is called off", () => {
    const first = standAt(INSIDE);
    const script: ScriptEntry[] = [
      [first.tick, "laneLeft", "press"],
      [first.tick + 20, "laneRight", "press"],
    ];
    const back = drive(level, script, LANE_CHANGE_TICKS + 200, first);
    expect(back.car).toMatchObject({
      laneChange: null,
      place: { lane: KERB_LANE },
    });
    expect(codesOf(back)).toEqual(["BAD_STOP", "NO_SIGNAL"]);
  });

  it("counts a pull-in at standstill from the tick the car is nearer the kerb", () => {
    const slow = from(INSIDE - metres(2), kmh(4), KERB_LANE - 1);
    const begun = drive(level, [[0, "laneRight", "press"]], 2, slow);
    expect(begun.car.laneChange).toMatchObject({ to: KERB_LANE });
    expect(begun.car.speed).toBe(0);
    const before = drive(level, [], LANE_CHANGE_TICKS / 2 - 3, begun);
    expect(before.car.laneChange?.ticksLeft).toBe(LANE_CHANGE_TICKS / 2 + 1);
    expect(before.car.barredTicks).toBe(0);
    const half = drive(level, [], 1, before);
    expect(half.car.barredTicks).toBe(1);
    const almost = drive(level, [], BAD_STOP_TICKS - 2, half);
    expect(codesOf(almost)).toEqual(["NO_SIGNAL"]);
    expect(codesOf(drive(level, [], 1, almost))).toEqual([
      "NO_SIGNAL",
      "BAD_STOP",
    ]);
  });

  it("is not fined for a pull-out held up by the end of the kerb", () => {
    const ending: Level = patchSegment(open, ROAD, {
      kerb: [{ from: 0, to: TO, noStopping: true }],
    });
    const script: ScriptEntry[] = [
      [0, "throttle", "press"],
      [0, "laneLeft", "press"],
    ];
    const start = from(TO - metres(0.5), 0, KERB_LANE, ending);
    let state = start;
    let stood = false;
    for (let n = 0; n < LANE_CHANGE_TICKS; n++) {
      state = drive(ending, script, 1, state);
      stood ||= n > 10 && state.car.speed === 0;
    }
    expect(stood).toBe(true);
    expect(codesOf(state)).toEqual(["NO_SIGNAL"]);
  });

  it("is fined again for a car that comes back from beyond half-way and stands", () => {
    const first = standAt(INSIDE);
    const script: ScriptEntry[] = [
      [first.tick, "laneLeft", "press"],
      [first.tick + 40, "laneRight", "press"],
    ];
    const back = drive(level, script, 300, first);
    expect(back.car).toMatchObject({
      laneChange: null,
      place: { lane: KERB_LANE },
    });
    expect(codesOf(back)).toEqual(["BAD_STOP", "NO_SIGNAL", "BAD_STOP"]);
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
