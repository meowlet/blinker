import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { judgeWalkers, watchCrossing } from "./crossings";
import type { Crossing, Level } from "./level";
import type { RunState } from "./run-state";
import { stopDistance } from "./speed";
import { codesOf, drive, patchSegment, startInLane } from "./testing";
import { CROSSING_REACTION_TICKS, SPEEDING_MARGIN } from "./tuning";
import { kmh, metres, seconds } from "./units";

const PERIOD = seconds(20);
const WAIT = seconds(3);
const CROSS = seconds(6);
const FROM = metres(300);
const first: Crossing = {
  segmentId: 0,
  from: FROM,
  to: metres(304),
  period: PERIOD,
  offset: 0,
  wait: WAIT,
  cross: CROSS,
};
const plain = buildLevel(straightRoad());
const road: Level = { ...plain, crossings: [first] };
const SPEED = kmh(30);

function toStop(speed: number): number {
  return stopDistance(speed, road.grip) + speed * CROSSING_REACTION_TICKS;
}

function approach(
  level: Level,
  o: { tick: number; back: number; speed?: number; could?: boolean | null },
): RunState {
  const from = startInLane(level, {
    speed: o.speed ?? SPEED,
    pos: FROM - o.back,
  });
  return {
    ...from,
    tick: o.tick,
    car: { ...from.car, couldStopForCrossing: o.could ?? null },
  };
}

describe("a car whose stop was never judged", () => {
  it("gets NO_YIELD when it enters while pedestrians wait", () => {
    const { car } = approach(road, { tick: 0, back: -1 });
    const before = { ...car.place, pos: FROM };
    expect(car.couldStopForCrossing).toBeNull();
    expect(judgeWalkers(road, before, car, WAIT - 1)).toMatchObject({
      codes: ["NO_YIELD"],
      hit: false,
    });
    expect(judgeWalkers(road, before, car, WAIT + CROSS).codes).toEqual([]);
  });
});

describe("a car that could not stop when the pedestrians appeared", () => {
  it("still crashes when it enters while they cross", () => {
    const { car } = approach(road, { tick: 0, back: -1, could: false });
    const before = { ...car.place, pos: FROM };
    expect(judgeWalkers(road, before, car, WAIT).hit).toBe(true);
    const from = approach(road, { tick: WAIT, back: metres(1), could: false });
    const end = drive(road, [], 30, from);
    expect(end.status).toBe("crashed");
    expect(codesOf(end)).toEqual([]);
  });

  it("is judged by step on the first tick of waiting, from where the car is before it moves", () => {
    const back = toStop(SPEED);
    const early = approach(road, { tick: PERIOD - 1, back: back + SPEED });
    expect(drive(road, [], 1, early).car.couldStopForCrossing).toBeNull();
    const onTime = approach(road, { tick: PERIOD, back });
    expect(drive(road, [], 1, onTime).car.couldStopForCrossing).toBe(true);
    const short = approach(road, { tick: PERIOD, back: back - 1 });
    expect(drive(road, [], 1, short).car.couldStopForCrossing).toBe(false);
    const kept = drive(road, [], 2, early);
    expect(kept.car.couldStopForCrossing).toBe(true);
  });
});

describe("two crossings on one segment", () => {
  const second: Crossing = {
    ...first,
    from: metres(320),
    to: metres(324),
    offset: WAIT + CROSS,
  };
  const both: Level = { ...plain, crossings: [second, first] };

  it("judges the stop for the nearer one only", () => {
    const tick = WAIT + CROSS;
    const { car } = approach(both, { tick, back: metres(30) });
    expect(watchCrossing(both, car, tick).couldStopForCrossing).toBeNull();
    expect(watchCrossing(both, car, 0).couldStopForCrossing).toBe(true);
  });

  it("still counts a crossing whose edge the front stands exactly on", () => {
    const { car } = approach(both, { tick: 0, back: 0 });
    expect(watchCrossing(both, car, 0).couldStopForCrossing).toBe(false);
    const past = { ...car, place: { ...car.place, pos: FROM + 1 } };
    expect(watchCrossing(both, past, 0).couldStopForCrossing).toBeNull();
    expect(watchCrossing(both, past, WAIT + CROSS).couldStopForCrossing).toBe(
      true,
    );
  });

  it("gives NO_YIELD at the first and a crash at the second when they touch", () => {
    const touching: Level = {
      ...plain,
      crossings: [
        first,
        { ...first, from: first.to, to: metres(308), offset: -WAIT },
      ],
    };
    const from = approach(touching, {
      tick: WAIT - 60,
      back: metres(1),
      could: true,
    });
    const end = drive(touching, [], 59, from);
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
    expect(end.status).toBe("crashed");
    expect(end.car.place.pos).toBeGreaterThan(first.to);
    expect(end.car.place.pos).toBeLessThanOrEqual(first.to + SPEED);
  });
});

describe("a limit that changes behind the edge of a crossing", () => {
  const faster = patchSegment(road, 0, {
    limits: [
      { from: 0, mkmh: kmh(50) },
      { from: FROM + 1, mkmh: kmh(90) },
    ],
  });

  it("does not raise the speed a driver is judged at", () => {
    const allowed = kmh(50) + SPEEDING_MARGIN;
    const back = toStop(allowed);
    const { car } = approach(faster, { tick: 0, back, speed: kmh(80) });
    expect(watchCrossing(faster, car, 0).couldStopForCrossing).toBe(true);
    const nearer = { ...car, place: { ...car.place, pos: FROM - back + 1 } };
    expect(watchCrossing(faster, nearer, 0).couldStopForCrossing).toBe(false);
  });
});
