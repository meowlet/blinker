import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { startInLane, withNpcs, type NpcSeed } from "./testing";
import { laneToPass, passOf } from "./testing-pass";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ lanes: 3, limitKmh: 80 }));
const ROAD = road.start.segmentId;
const AT = metres(200);
const END = segmentOf(road, ROAD).length;
const HOME = [1];

type Seed = { lane: number; atM: number; kmh: number };

function asked(o: {
  others: Seed[];
  lane?: number;
  pos?: number;
  lanes?: number[];
  speedKmh?: number;
}) {
  const pos = o.pos ?? AT;
  const start = startInLane(road, {
    lane: o.lane ?? 1,
    pos,
    speed: kmh(o.speedKmh ?? 60),
  });
  const seeds: NpcSeed[] = o.others.map((other) => ({
    segmentId: ROAD,
    lane: other.lane,
    pos: pos + metres(other.atM),
    kmh: other.kmh,
  }));
  const { level, state } = withNpcs(road, start, seeds);
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car is on a segment");
  return passOf(level, state, place, o.lanes ?? HOME);
}

const SLOW: Seed = { lane: 1, atM: 30, kmh: 40 };

describe("the lane the test pilot takes to pass", () => {
  it("is the left one behind a slow vehicle when that lane is empty", () => {
    expect(asked({ others: [SLOW] })).toEqual({
      held: true,
      boxedIn: false,
      lane: 0,
    });
  });

  it("is the right one when a vehicle is level with the car on the left", () => {
    const beside: Seed = { lane: 0, atM: 3, kmh: 60 };
    expect(asked({ others: [SLOW, beside] }).lane).toBe(2);
  });

  it("is none with a vehicle within 25 m in both lanes beside, and the car counts as boxed in", () => {
    const left: Seed = { lane: 0, atM: 20, kmh: 60 };
    const right: Seed = { lane: 2, atM: -20, kmh: 60 };
    expect(asked({ others: [SLOW, left, right] })).toEqual({
      held: true,
      boxedIn: true,
      lane: null,
    });
  });

  it("is none while a faster vehicle closes from behind inside the room the lane arrows keep", () => {
    const fast = (atM: number): Seed[] => [
      { lane: 0, atM, kmh: 80 },
      { lane: 2, atM, kmh: 80 },
    ];
    expect(asked({ others: [SLOW, ...fast(-32)] }).lane).toBe(null);
    expect(asked({ others: [SLOW, ...fast(-60)] }).lane).toBe(0);
  });

  it("is none when the vehicle ahead is further than 40 m or less than 10 km/h under the limit", () => {
    expect(asked({ others: [{ ...SLOW, atM: 45 }] })).toMatchObject({
      held: false,
      lane: null,
    });
    expect(asked({ others: [{ ...SLOW, kmh: 75 }] }).held).toBe(false);
  });

  it("is none behind a lane that is held up just as much", () => {
    const queue: Seed[] = [0, 2].map((lane) => ({ lane, atM: 35, kmh: 40 }));
    expect(asked({ others: [SLOW, ...queue] })).toMatchObject({
      boxedIn: true,
      lane: null,
    });
  });

  it("is none when the road ends before the car would be back in its lane", () => {
    expect(asked({ others: [SLOW], pos: END - metres(200) }).lane).toBe(null);
  });

  it("is none in a car that is changing lane", () => {
    const start = startInLane(road, { lane: 1, pos: AT, speed: kmh(60) });
    const moving = {
      ...start,
      car: {
        ...start.car,
        laneChange: { to: 0, ticksLeft: 10, solidCrossed: false },
      },
    };
    const seeds = [{ segmentId: ROAD, lane: 1, pos: AT + metres(30), kmh: 40 }];
    const { level, state } = withNpcs(road, moving, seeds);
    const { place } = state.car;
    if (place.kind !== "segment") throw new Error("the car is on a segment");
    expect(laneToPass(level, state, place, HOME)).toBe(null);
  });
});

describe("the test pilot out of its lane beside slow vehicles", () => {
  it("stays out until the last of them within 120 m is 25 m behind", () => {
    const beside: Seed = { lane: 1, atM: 10, kmh: 40 };
    const next: Seed = { lane: 1, atM: 100, kmh: 40 };
    const passed: Seed = { lane: 1, atM: -30, kmh: 40 };
    expect(asked({ lane: 0, others: [beside] }).lane).toBe(0);
    expect(asked({ lane: 0, others: [passed, next] }).lane).toBe(0);
    expect(asked({ lane: 0, others: [passed] }).lane).toBe(null);
  });

  it("goes back at once when the road left is too short to pass them", () => {
    const beside: Seed = { lane: 1, atM: 10, kmh: 40 };
    const pos = END - metres(150);
    expect(asked({ lane: 0, pos, others: [beside] }).lane).toBe(null);
  });

  it("stays out while a faster vehicle closes from behind in its lane", () => {
    const fast: Seed = { lane: 1, atM: -32, kmh: 80 };
    expect(asked({ lane: 0, others: [fast] }).lane).toBe(0);
  });

  it("counts as boxed in behind a slow vehicle of its own", () => {
    const beside: Seed = { lane: 1, atM: 10, kmh: 40 };
    const ahead: Seed = { lane: 0, atM: 30, kmh: 40 };
    expect(asked({ lane: 0, others: [beside, ahead] })).toEqual({
      held: true,
      boxedIn: true,
      lane: 0,
    });
  });
});
