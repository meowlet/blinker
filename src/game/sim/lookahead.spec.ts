import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  roundabout,
  straightRoad,
} from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import type { RunState } from "./run-state";
import {
  drive,
  hold,
  nearEndOf,
  onSegment,
  patchSegment,
  startInLane,
} from "./testing";
import { AUTO_STOP_DECEL } from "./tuning";
import { kmh, metres, speedToStopWithin } from "./units";

const cross = buildLevel(crossroads());
const ring = buildLevel(roundabout());
const DECEL = Math.floor((AUTO_STOP_DECEL * cross.grip) / 1000);
const SMOOTH_ABOVE = 8 * DECEL;
const SMOOTH_DROP = DECEL + Math.ceil(DECEL / 8) + 2;
const FAST = kmh(90);

function laneEnd(level: Level, segmentId: number, lane: number, atM: number) {
  return patchSegment(level, segmentId, {
    laneEnds: [{ lane, at: metres(atM) }],
  });
}

function pushOn(
  level: Level,
  from: RunState,
  ticks: number,
  each: (before: RunState, after: RunState) => void,
): RunState {
  let state = from;
  for (let n = 0; n < ticks; n++) {
    const after = drive(level, [[from.tick, "throttle", "press"]], 1, state);
    each(state, after);
    state = after;
  }
  return state;
}

function brakesSmoothly(before: RunState, after: RunState): void {
  if (before.car.speed < SMOOTH_ABOVE) return;
  const drop = before.car.speed - after.car.speed;
  expect(drop, `at tick ${before.tick}`).toBeLessThanOrEqual(SMOOTH_DROP);
}

describe("a car heading for something that blocks its way past a junction", () => {
  it("slows no harder than the automatic stop for a lane end past one junction", () => {
    const level = laneEnd(cross, 4, 0, 3);
    const from = nearEndOf(level, 0, {
      back: metres(150),
      speed: FAST,
      exit: 2,
    });
    const state = pushOn(level, from, 1500, brakesSmoothly);
    expect(state.car).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: 4, pos: metres(3) },
    });
  });

  it("slows no harder than that for a lane end past two junctions", () => {
    const level = laneEnd(ring, 9, 1, 10);
    const from = nearEndOf(level, 0, {
      lane: 1,
      back: metres(150),
      speed: FAST,
      exit: 0,
    });
    const state = pushOn(level, from, 1500, brakesSmoothly);
    expect(state.car).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: 9, pos: metres(10) },
    });
  });

  it("slows no harder than that for the end of the next segment, where it has no exit", () => {
    const short = patchSegment(cross, 4, { length: metres(10), kerb: [] });
    const from = nearEndOf(short, 0, {
      back: metres(150),
      speed: FAST,
      exit: 2,
    });
    const state = pushOn(short, from, 1500, brakesSmoothly);
    expect(state.car).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: 4, pos: metres(10) },
    });
  });

  it("reckons with the lane it is nearer to when it is between two", () => {
    const level = laneEnd(ring, 6, 1, 3);
    const wayOut = junctionOf(level, 1).connectors.find((c) => c.to === 6);
    if (!wayOut) throw new Error("no way out of the ring");
    const from = nearEndOf(level, 8, {
      lane: 0,
      back: metres(5),
      speed: kmh(40),
      exit: 1,
      laneChange: { to: 1, ticksLeft: 20, solidCrossed: true },
    });
    const room = metres(5) + wayOut.length + metres(3);
    expect(drive(level, [], 1, from).car.speed).toBe(
      speedToStopWithin(room, DECEL),
    );
    const staying = { ...from, car: { ...from.car, laneChange: null } };
    expect(drive(level, [], 1, staying).car.speed).toBe(kmh(40));
  });
});

describe("a car with a free road ahead", () => {
  it("is not slowed through one junction after another", () => {
    const from = nearEndOf(ring, 0, {
      lane: 1,
      back: metres(150),
      speed: FAST,
      exit: 0,
    });
    const arcs = new Set<number>();
    pushOn(ring, from, 1500, (_before, after) => {
      expect(after.car.speed).toBe(FAST);
      if (onSegment(after)) arcs.add(after.car.place.id);
    });
    expect([...arcs]).toEqual([0, 8, 9, 10, 11]);
  });

  it("is not slowed before a junction it goes straight across", () => {
    const from = nearEndOf(cross, 0, {
      back: metres(150),
      speed: FAST,
      exit: 2,
    });
    const state = pushOn(cross, from, 420, (_before, after) => {
      expect(after.car.speed).toBe(FAST);
    });
    expect(state.car.place).toMatchObject({ kind: "segment", id: 4 });
  });

  it("is not slowed by the end of a lane it leaves in this tick", () => {
    const road = buildLevel(straightRoad());
    const level = laneEnd(road, 0, 0, 300);
    const from = startInLane(level, { speed: kmh(50), pos: metres(300) - 10 });
    const car = {
      ...from.car,
      laneChange: { to: 1, ticksLeft: 1, solidCrossed: true },
    };
    const state = drive(level, [], 1, { ...from, car });
    expect(state.car).toMatchObject({ speed: kmh(50), laneChange: null });
    expect(state.car.place.pos).toBe(metres(300) - 10 + kmh(50));
  });
});

describe("a car changing onto a kerb that runs to the end of the segment", () => {
  const SOUTH = 0;
  const length = segmentOf(cross, SOUTH).length;
  const level = patchSegment(cross, SOUTH, {
    kerb: [{ from: 0, to: length, noStopping: false }],
  });
  const changing = (ticksLeft: number) =>
    nearEndOf(level, SOUTH, {
      lane: 1,
      back: metres(20),
      speed: kmh(50),
      exit: 2,
      laneChange: { to: 2, ticksLeft, solidCrossed: true },
    });

  it("treats the end as closed from the start of the change", () => {
    const slowed = speedToStopWithin(metres(20), DECEL);
    expect(drive(level, [], 1, changing(80)).car.speed).toBe(slowed);
    expect(drive(level, [], 1, changing(30)).car.speed).toBe(slowed);
  });

  it("brakes smoothly and stops at the end", () => {
    const far = nearEndOf(level, SOUTH, {
      lane: 1,
      back: metres(100),
      speed: kmh(50),
      exit: 2,
    });
    const started = drive(level, [[far.tick, "laneRight", "press"]], 1, far);
    expect(started.car.laneChange).toMatchObject({ to: 2 });
    const state = pushOn(level, started, 1500, brakesSmoothly);
    expect(state.car).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: SOUTH, lane: 2, pos: length },
    });
  });

  it("leaves the end open for a car that stays in its lane", () => {
    const from = nearEndOf(level, SOUTH, {
      lane: 1,
      back: metres(20),
      speed: kmh(50),
      exit: 2,
    });
    expect(drive(level, hold("throttle"), 1, from).car.speed).toBeGreaterThan(
      kmh(50),
    );
    expect(connectorOf(junctionOf(level, 0), 6).fromLane).toBe(1);
  });
});
