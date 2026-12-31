import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
  type Segment,
} from "./level";
import type { Car, RunState } from "./run-state";
import { drive, hold, patchSegment, startInLane } from "./testing";
import { LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad());
const ROAD = level.start.segmentId;
const LENGTH = segmentOf(level, ROAD).length;
const END_AT = metres(300);

type Key = "laneLeft" | "laneRight";

function press(
  key: Key,
  o: { lane?: number; pos?: number; speed?: number; on?: Level } = {},
): RunState {
  const on = o.on ?? level;
  const from = startInLane(on, {
    lane: o.lane ?? 0,
    speed: o.speed ?? kmh(50),
    pos: o.pos ?? metres(100),
  });
  return drive(on, [[0, key, "press"]], 1, from);
}

function patched(patch: Partial<Segment>): Level {
  return patchSegment(level, ROAD, patch);
}

function posOf(state: RunState): number {
  return state.car.place.pos;
}

function laneOf(state: RunState): number {
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car left the segment");
  return place.lane;
}

function furthest(
  on: Level,
  from: RunState,
  ticks: number,
  during: (car: Car) => boolean = () => true,
): number {
  let state = from;
  let far = 0;
  for (let n = 0; n < ticks; n++) {
    state = drive(on, [[from.tick, "throttle", "press"]], 1, state);
    if (during(state.car)) far = Math.max(far, posOf(state));
  }
  return far;
}

describe("the lane a change goes to", () => {
  it("may be the oncoming lane of a road without a median", () => {
    expect(press("laneLeft").car.laneChange).toMatchObject({ to: -1 });
  });

  it("is not the oncoming lane behind a median", () => {
    const state = press("laneLeft", { on: patched({ median: true }) });
    expect(state.car.laneChange).toBeNull();
    expect(state.penalties).toEqual([]);
  });

  it("is not the oncoming lane of a one-way road", () => {
    const state = press("laneLeft", { on: patched({ oppositeId: null }) });
    expect(state.car.laneChange).toBeNull();
  });

  it("is nothing left of the oncoming lane", () => {
    expect(press("laneLeft", { lane: -1 }).car.laneChange).toBeNull();
    expect(press("laneRight", { lane: -1 }).car.laneChange).toMatchObject({
      to: 0,
    });
  });

  it("is the kerb only where a kerb range covers the car", () => {
    const beside = press("laneRight", { lane: 1, pos: metres(30) });
    expect(beside.car.laneChange).toMatchObject({ to: 2 });
    const past = press("laneRight", { lane: 1, pos: metres(100) });
    expect(past.car.laneChange).toBeNull();
    expect(past.penalties).toEqual([]);
  });

  it("is nothing right of the kerb", () => {
    const kerb = { lane: 2, pos: metres(30) };
    expect(press("laneRight", kerb).car.laneChange).toBeNull();
    expect(press("laneLeft", kerb).car.laneChange).toMatchObject({ to: 1 });
  });
});

describe("the end of the segment", () => {
  const reach = kmh(50) * LANE_CHANGE_TICKS;

  it("refuses a change that would not finish before it", () => {
    const state = press("laneRight", { pos: LENGTH - reach + 1 });
    expect(state.car.laneChange).toBeNull();
    expect(state.penalties).toEqual([]);
  });

  it("allows a change that finishes exactly at it", () => {
    const state = press("laneRight", { pos: LENGTH - reach });
    expect(state.car.laneChange).toMatchObject({ to: 1 });
  });

  function midChangeAtEnd(o: { ticksLeft: number; exit: number | null }) {
    const from = startInLane(level, { speed: kmh(50), pos: LENGTH - 100 });
    const car: Car = {
      ...from.car,
      exit: o.exit,
      signal: "right",
      signalTicks: 80,
      laneChange: { to: 1, ticksLeft: o.ticksLeft + 1, solidCrossed: true },
    };
    return drive(level, [], 1, { ...from, car });
  }

  function laneLeftFrom(state: RunState): number {
    const { place } = state.car;
    if (place.kind !== "connector") throw new Error("the car did not cross");
    return connectorOf(junctionOf(level, place.junctionId), place.id).fromLane;
  }

  it("puts a car that crosses it mid-change in the nearer lane", () => {
    const near = midChangeAtEnd({ ticksLeft: 45, exit: 0 });
    expect(laneLeftFrom(near)).toBe(1);
    expect(near.car).toMatchObject({ laneChange: null, signal: "off" });
    const far = midChangeAtEnd({ ticksLeft: 46, exit: 0 });
    expect(laneLeftFrom(far)).toBe(0);
    expect(far.car).toMatchObject({ laneChange: null, signal: "off" });
  });

  it("lets the change go on while the car waits at it with no exit chosen", () => {
    const state = midChangeAtEnd({ ticksLeft: 45, exit: null });
    expect(posOf(state)).toBe(LENGTH);
    expect(laneOf(state)).toBe(0);
    expect(state.car.laneChange).toMatchObject({ to: 1, ticksLeft: 45 });
  });

  it("leaves a change alone before the car reaches it", () => {
    const from = startInLane(level, { speed: kmh(50), pos: LENGTH - 500 });
    const laneChange = { to: 1, ticksLeft: 60, solidCrossed: true };
    const state = drive(level, [], 1, {
      ...from,
      car: { ...from.car, laneChange },
    });
    expect(posOf(state)).toBeLessThan(LENGTH);
    expect(state.car.laneChange).toMatchObject({ to: 1, ticksLeft: 59 });
  });
});

describe("a lane that ends", () => {
  const ending = patched({ laneEnds: [{ lane: 1, at: END_AT }] });
  const inLane = (lane: number, pos: number, speed = kmh(50), on = ending) =>
    startInLane(on, { lane, pos, speed });

  it("stops a car in that lane at its end", () => {
    const from = inLane(1, metres(100));
    expect(furthest(ending, from, 3000)).toBe(END_AT);
    const state = drive(ending, hold("throttle"), 3000, from);
    expect(state.car.speed).toBe(0);
    expect(posOf(state)).toBeLessThanOrEqual(END_AT);
  });

  it("is never passed by a car that arrives too fast to stop", () => {
    const from = inLane(1, END_AT - metres(3), kmh(90));
    expect(furthest(ending, from, 300)).toBe(END_AT);
  });

  it("does not stop a car in another lane", () => {
    const state = drive(ending, hold("throttle"), 1500, inLane(0, metres(100)));
    expect(posOf(state)).toBeGreaterThan(END_AT);
  });

  it("stops the car at the nearest of several ends", () => {
    const laneEnds = [
      { lane: 1, at: metres(500) },
      { lane: 1, at: END_AT },
      { lane: 0, at: metres(200) },
    ];
    const on = patched({ laneEnds });
    const from = inLane(1, metres(100), kmh(50), on);
    expect(furthest(on, from, 3000)).toBe(END_AT);
  });

  it("holds a car that is leaving it until the change is done", () => {
    const from = inLane(1, END_AT - metres(15));
    const started = drive(ending, [[0, "laneLeft", "press"]], 1, from);
    expect(started.car.laneChange).toMatchObject({ to: 0 });
    const changing = (car: Car) => car.laneChange !== null;
    expect(furthest(ending, started, 600, changing)).toBeLessThanOrEqual(
      END_AT,
    );
    expect(furthest(ending, started, 600)).toBeGreaterThan(END_AT);
  });

  it("holds a car that is entering it", () => {
    const from = inLane(0, END_AT - metres(25));
    const started = drive(ending, [[0, "laneRight", "press"]], 1, from);
    expect(started.car.laneChange).toMatchObject({ to: 1 });
    expect(furthest(ending, started, 3000)).toBe(END_AT);
  });

  it("cannot be entered when the change would not finish before its end", () => {
    const reach = kmh(50) * LANE_CHANGE_TICKS;
    const late = press("laneRight", { on: ending, pos: END_AT - reach + 1 });
    expect(late.car.laneChange).toBeNull();
    expect(late.penalties).toEqual([]);
    const past = press("laneRight", { on: ending, pos: END_AT + metres(50) });
    expect(past.car.laneChange).toBeNull();
    const inTime = press("laneRight", { on: ending, pos: END_AT - reach });
    expect(inTime.car.laneChange).toMatchObject({ to: 1 });
  });
});
