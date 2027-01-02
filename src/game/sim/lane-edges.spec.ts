import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad());
const ROAD = level.start.segmentId;
const KERB = segmentOf(level, ROAD).kerb[1] ?? { from: 0, to: 0 };
const KERB_LANE = segmentOf(level, ROAD).lanes;
const REACH = kmh(50) * LANE_CHANGE_TICKS;
const END_AT = metres(300);
const ending = patchSegment(level, ROAD, {
  laneEnds: [{ lane: 1, at: END_AT }],
});

type Start = { lane: number; pos: number; speed?: number; on?: Level };

function run(o: Start, script: ScriptEntry[], ticks = 1): RunState {
  const on = o.on ?? level;
  const from = startInLane(on, { speed: kmh(50), ...o });
  return drive(on, script, ticks, from);
}

function furthest(o: Start, script: ScriptEntry[], changing = false): number {
  const on = o.on ?? level;
  let state = startInLane(on, { speed: kmh(50), ...o });
  let far = 0;
  for (let n = 0; n < 3000; n++) {
    state = drive(on, script, 1, state);
    if (!changing || state.car.laneChange !== null)
      far = Math.max(far, state.car.place.pos);
  }
  return far;
}

const GO: ScriptEntry = [0, "throttle", "press"];
const RIGHT: ScriptEntry = [0, "laneRight", "press"];
const LEFT: ScriptEntry = [0, "laneLeft", "press"];

describe("the end of a kerb", () => {
  it("refuses a change onto the kerb that would not finish beside it", () => {
    const late = run({ lane: 1, pos: KERB.to - REACH + 1 }, [RIGHT]);
    expect(late.car.laneChange).toBeNull();
    expect(late.penalties).toEqual([]);
    const inTime = run({ lane: 1, pos: KERB.to - REACH }, [RIGHT]);
    expect(inTime.car.laneChange).toMatchObject({ to: KERB_LANE });
  });

  it("starts the kerb exactly where its range starts", () => {
    const before = run({ lane: 1, pos: KERB.from - 1 }, [RIGHT]);
    expect(before.car.laneChange).toBeNull();
    const at = run({ lane: 1, pos: KERB.from }, [RIGHT]);
    expect(at.car.laneChange).toMatchObject({ to: KERB_LANE });
  });

  it("stops a car that drives along the kerb", () => {
    const from = { lane: KERB_LANE, pos: KERB.from + metres(10), speed: 0 };
    expect(furthest(from, [GO])).toBe(KERB.to);
    expect(run(from, [GO], 3000).car.speed).toBe(0);
  });

  it("holds a car that is pulling onto the kerb", () => {
    const from = { lane: 1, pos: KERB.to - REACH };
    expect(run(from, [RIGHT]).car.laneChange).not.toBeNull();
    expect(furthest(from, [GO, RIGHT])).toBe(KERB.to);
  });

  it("is the end of the last of several kerb ranges in a row", () => {
    const middle = KERB.from + metres(20);
    const on = patchSegment(level, ROAD, {
      kerb: [
        { from: middle, to: KERB.to, noStopping: true },
        { from: KERB.from, to: middle, noStopping: false },
      ],
    });
    const from = { lane: KERB_LANE, pos: KERB.from, speed: 0, on };
    expect(furthest(from, [GO])).toBe(KERB.to);
  });
});

describe("a car that stands still", () => {
  const signalled: ScriptEntry[] = [
    [0, "signalLeft", "press"],
    [60, "laneLeft", "press"],
  ];

  it("may pull out from the kerb", () => {
    const from = { lane: KERB_LANE, pos: KERB.from + metres(10), speed: 0 };
    const state = run(from, signalled, 61);
    expect(state.car.laneChange).toMatchObject({ to: KERB_LANE - 1 });
    expect(state.penalties).toEqual([]);
    const done = run(from, signalled, 150);
    expect(done.car).toMatchObject({ laneChange: null, place: { lane: 1 } });
    expect(codesOf(run(from, [LEFT]))).toEqual(["NO_SIGNAL"]);
  });

  it("may leave a lane at its end", () => {
    const from = { lane: 1, pos: END_AT, speed: 0, on: ending };
    const state = run(from, signalled, 61);
    expect(state.car.laneChange).toMatchObject({ to: 0 });
    expect(state.penalties).toEqual([]);
    expect(run(from, [GO, ...signalled], 150).car.place).toMatchObject({
      lane: 0,
    });
    expect(furthest(from, [GO, ...signalled])).toBeGreaterThan(END_AT);
  });

  it("may leave a lane that ends ahead", () => {
    const from = { lane: 1, pos: END_AT - metres(5), speed: 0, on: ending };
    expect(run(from, [LEFT]).car.laneChange).toMatchObject({ to: 0 });
  });

  it("may not change lanes otherwise", () => {
    const other = { lane: 0, pos: END_AT, speed: 0, on: ending };
    expect(run(other, [RIGHT]).car.laneChange).toBeNull();
    expect(run(other, [LEFT]).car.laneChange).toBeNull();
    const past = { lane: 1, pos: END_AT + 1, speed: 0, on: ending };
    expect(run(past, [LEFT]).car.laneChange).toBeNull();
    expect(run(past, [LEFT]).penalties).toEqual([]);
  });
});

describe("a lane end in the lane a change goes to", () => {
  it("holds the car while the change lasts", () => {
    const from = { lane: 0, pos: END_AT - REACH, on: ending };
    expect(run(from, [GO, RIGHT]).car.laneChange).toMatchObject({ to: 1 });
    const far = furthest(from, [GO, RIGHT], true);
    expect(far).toBeGreaterThan(END_AT - REACH);
    expect(far).toBeLessThanOrEqual(END_AT);
  });
});

describe("the ends of a solid line", () => {
  const AT = metres(150);
  const line = (from: number, to: number): Level =>
    patchSegment(level, ROAD, { solid: [{ boundary: 1, from, to }] });
  const point = line(AT, AT);
  const codes = (pos: number, on: Level) =>
    codesOf(run({ lane: 0, pos, on }, [RIGHT], LANE_CHANGE_TICKS));

  it("count as the line for the position after a step", () => {
    expect(codes(AT - kmh(50), point)).toEqual(["NO_SIGNAL", "SOLID_LINE"]);
    expect(codes(AT - kmh(50) + 1, point)).toEqual(["NO_SIGNAL"]);
    expect(codes(AT - kmh(50) - 1, point)).toEqual(["NO_SIGNAL"]);
  });

  it("count as the line for the position at the press", () => {
    const before = line(AT - metres(10), AT);
    expect(codes(AT, before)).toEqual(["NO_SIGNAL", "SOLID_LINE"]);
    expect(codes(AT + 1, before)).toEqual(["NO_SIGNAL"]);
    expect(codes(AT, point)).toEqual(["NO_SIGNAL", "SOLID_LINE"]);
  });

  it("count once when the press and the step are both on the line", () => {
    expect(codes(AT, line(AT, AT + metres(50)))).toEqual([
      "NO_SIGNAL",
      "SOLID_LINE",
    ]);
  });
});
