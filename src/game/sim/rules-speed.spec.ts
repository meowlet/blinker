import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { checkRules, limitAt } from "./rules";
import type { RunState } from "./run-state";
import { step } from "./step";
import { drive, startInLane } from "./testing";
import { SPEEDING_REPEAT_TICKS, SPEEDING_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const CHANGE_AT = metres(500);

function withLimits(
  level: Level,
  limits: { from: number; mkmh: number }[],
): Level {
  return {
    ...level,
    segments: level.segments.map((segment) =>
      segment.id === level.start.segmentId ? { ...segment, limits } : segment,
    ),
  };
}

const level = withLimits(buildLevel(straightRoad({ limitKmh: 50 })), [
  { from: 0, mkmh: kmh(50) },
  { from: CHANGE_AT, mkmh: kmh(40) },
]);
const road = segmentOf(level, level.start.segmentId);

function codes(state: RunState): string[] {
  return state.penalties.map((penalty) => penalty.code);
}

const ONE_FINE = SPEEDING_TICKS + SPEEDING_REPEAT_TICKS;

function cruiseAt(
  speed: number,
  o: { ticks?: number; pos?: number } = {},
): RunState {
  const from = startInLane(level, { speed, pos: o.pos ?? metres(20) });
  return drive(level, [], o.ticks ?? ONE_FINE, from);
}

function passLimitChangeAt(speed: number, ticks = ONE_FINE): RunState {
  return cruiseAt(speed, { ticks, pos: CHANGE_AT - metres(20) });
}

describe("limitAt", () => {
  it("is the limit of the stretch that holds the position", () => {
    expect(limitAt(road, 0)).toBe(kmh(50));
    expect(limitAt(road, CHANGE_AT - 1)).toBe(kmh(50));
    expect(limitAt(road, CHANGE_AT)).toBe(kmh(40));
    expect(limitAt(road, road.length)).toBe(kmh(40));
  });

  it("refuses a segment with no limit at the position", () => {
    expect(() => limitAt({ ...road, limits: [] }, 0)).toThrow();
  });
});

describe("SPEEDING", () => {
  it("is not given inside the margin of 4 km/h", () => {
    expect(cruiseAt(kmh(54)).penalties).toEqual([]);
    expect(cruiseAt(kmh(54)).car.speedingTicks).toBe(0);
  });

  it("is given just above the margin", () => {
    expect(codes(cruiseAt(kmh(54) + 1))).toEqual(["SPEEDING"]);
  });

  it("is not given for 1.2 seconds over the limit", () => {
    const state = cruiseAt(kmh(60), { ticks: SPEEDING_TICKS });
    expect(state.penalties).toEqual([]);
    expect(state.car.speedingTicks).toBe(72);
  });

  it("is given on the tick after 1.2 seconds over the limit", () => {
    const state = cruiseAt(kmh(60), { ticks: 73 });
    expect(state.penalties).toEqual([{ code: "SPEEDING", tick: 72 }]);
  });

  it("is given again every 2 seconds the car stays over the limit", () => {
    const first = SPEEDING_TICKS + 1;
    const again = first + SPEEDING_REPEAT_TICKS;
    expect(SPEEDING_REPEAT_TICKS).toBe(120);
    expect(codes(cruiseAt(kmh(60), { ticks: again - 2 }))).toHaveLength(1);
    expect(codes(cruiseAt(kmh(60), { ticks: again - 1 }))).toHaveLength(1);
    expect(cruiseAt(kmh(60), { ticks: again }).penalties).toEqual([
      { code: "SPEEDING", tick: first - 1 },
      { code: "SPEEDING", tick: again - 1 },
    ]);
    expect(codes(cruiseAt(kmh(60), { ticks: again + 1 }))).toHaveLength(2);
    expect(
      cruiseAt(kmh(60), { ticks: again + SPEEDING_REPEAT_TICKS }).penalties.map(
        (penalty) => penalty.tick,
      ),
    ).toEqual([72, 192, 312]);
  });

  it("starts the 2 seconds anew after the car has been back under the limit", () => {
    const over = cruiseAt(kmh(60), { ticks: 180 });
    const legal = drive(level, [], 1, {
      ...over,
      car: { ...over.car, speed: kmh(50) },
    });
    const again = { ...legal, car: { ...legal.car, speed: kmh(60) } };
    expect(
      drive(level, [], 193, again).penalties.map((penalty) => penalty.tick),
    ).toEqual([72, 253, 373]);
    expect(codes(drive(level, [], 192, again))).toHaveLength(2);
  });

  it("is not given when the car slows down in time", () => {
    const from = cruiseAt(kmh(60), { ticks: SPEEDING_TICKS });
    const slowed = drive(level, [], 300, {
      ...from,
      car: { ...from.car, speed: kmh(50) },
    });
    expect(slowed.penalties).toEqual([]);
    expect(slowed.car.speedingTicks).toBe(0);
  });

  it("starts counting again after the car has been back under the limit", () => {
    const first = cruiseAt(kmh(60), { ticks: 100 });
    const legal = drive(level, [], 1, {
      ...first,
      car: { ...first.car, speed: kmh(50) },
    });
    const again = { ...legal, car: { ...legal.car, speed: kmh(60) } };
    expect(codes(drive(level, [], 72, again))).toEqual(["SPEEDING"]);
    expect(drive(level, [], 73, again).penalties).toEqual([
      { code: "SPEEDING", tick: 72 },
      { code: "SPEEDING", tick: 173 },
    ]);
  });

  it("is given to a car that keeps 50 into the 40 zone", () => {
    expect(codes(passLimitChangeAt(kmh(50)))).toEqual(["SPEEDING"]);
  });

  it("is not given to a car that enters the 40 zone at 40", () => {
    expect(passLimitChangeAt(kmh(40), 600).penalties).toEqual([]);
  });

  it("counts from the tick the car enters the lower limit", () => {
    const state = passLimitChangeAt(kmh(50));
    const ticksToChange = Math.ceil(metres(20) / kmh(50));
    expect(state.penalties).toEqual([
      { code: "SPEEDING", tick: ticksToChange + SPEEDING_TICKS - 1 },
    ]);
  });

  it("stays one offence when a speeding car enters a lower limit", () => {
    expect(codes(passLimitChangeAt(kmh(60), 192))).toEqual(["SPEEDING"]);
  });

  it("carries the count across a limit change while still over", () => {
    const state = passLimitChangeAt(kmh(60), 73);
    expect(state.car.place.pos).toBeGreaterThan(CHANGE_AT);
    expect(state.penalties).toEqual([{ code: "SPEEDING", tick: 72 }]);
  });

  it("is forgiven when the limit rises above the speed in time", () => {
    const rising = withLimits(level, [
      { from: 0, mkmh: kmh(40) },
      { from: CHANGE_AT, mkmh: kmh(60) },
    ]);
    const from = startInLane(rising, {
      speed: kmh(50),
      pos: CHANGE_AT - metres(10),
    });
    const state = drive(rising, [], 300, from);
    expect(state.penalties).toEqual([]);
    expect(state.car.speedingTicks).toBe(0);
  });

  it("neither counts nor forgives on a connector, which has no limit", () => {
    const car = {
      ...startInLane(level, { speed: kmh(60) }).car,
      place: { kind: "connector" as const, id: 0, junctionId: 0, pos: 0 },
      speedingTicks: 50,
    };
    const judged = checkRules(level, car);
    expect(judged.car.speedingTicks).toBe(50);
    expect(judged.codes).not.toContain("SPEEDING");
  });

  it("leaves the state it was given untouched", () => {
    const from = cruiseAt(kmh(60), { ticks: SPEEDING_TICKS });
    const before = structuredClone(from);
    const next = step(level, from, []);
    expect(from).toEqual(before);
    expect(next.penalties).not.toBe(from.penalties);
    expect(next.penalties).toHaveLength(1);
  });
});
