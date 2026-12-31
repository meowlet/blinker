import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
  type TrafficSpawn,
} from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import { stopDistance } from "./speed";
import { step } from "./step";
import { toEvents, withNpcs } from "./testing";
import { ACCEL, CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { brakeDistance, kmh, metres } from "./units";

const town = loadLevel("test-town");
const SPAWN = 2;

function spawnOf(level: Level, index: number): TrafficSpawn {
  const spawn = level.traffic[index];
  if (!spawn) throw new Error(`no spawn ${index}`);
  return spawn;
}

const due = spawnOf(town, SPAWN);
const BEHIND = 19;
const THROUGH = connectorOf(junctionOf(town, 12), 3);
const only: Level = {
  ...town,
  crossings: [],
  traffic: town.traffic.map((spawn, index) =>
    index === SPAWN ? spawn : { ...spawn, tick: -1 },
  ),
};

function behind(gap: number): Place {
  const along = THROUGH.length + due.pos - gap;
  if (along >= 0)
    return { kind: "connector", id: THROUGH.id, junctionId: 12, pos: along };
  const road = segmentOf(town, BEHIND);
  return { kind: "segment", id: BEHIND, lane: 0, pos: road.length + along };
}

function arrive(gapM: number, speed: number, brakeAfter: number | null) {
  const base = initialState(only);
  let state: RunState = {
    ...base,
    tick: due.tick,
    car: { ...base.car, place: behind(metres(gapM)), speed, exit: 1 },
  };
  let seen: number | null = null;
  let nearest = Infinity;
  for (let n = 0; n < 600 && state.status === "running"; n++) {
    const brakes = seen !== null && n === seen + (brakeAfter ?? -1);
    state = step(
      only,
      state,
      brakes ? toEvents([[state.tick, "brake", "press"]]) : [],
    );
    const [npc] = state.npcs;
    if (!npc) continue;
    seen ??= n;
    const { place } = state.car;
    if (place.kind === "segment" && place.id === due.segmentId)
      nearest = Math.min(nearest, Math.abs(npc.place.pos - place.pos));
  }
  return { state, seen, nearest };
}

describe(
  "a spawn just past a junction the car comes out of",
  { timeout: 30_000 },
  () => {
    it("is where the test town has one", () => {
      expect(THROUGH).toMatchObject({ from: BEHIND, to: due.segmentId });
      expect(due).toMatchObject({ segmentId: 17, lane: 0, pos: metres(5) });
    });

    it.each([40, 60])(
      "never appears where the car at %i km/h cannot stop behind it",
      (speedKmh) => {
        const speed = kmh(speedKmh);
        const crashes: string[] = [];
        let appeared = 0;
        for (const brakeAfter of [null, 1, 20, 45])
          for (let gap = 5; gap <= 70; gap += 0.5) {
            const { state, seen } = arrive(gap, speed, brakeAfter);
            if (seen !== null) appeared++;
            if (state.status === "crashed")
              crashes.push(`${gap} m, brake after ${brakeAfter}`);
          }
        expect(crashes).toEqual([]);
        expect(appeared).toBe(4 * 131);
      },
    );

    it("appears at once in front of a car it can get away from, and is held one position nearer", () => {
      const speed = kmh(40);
      const room = brakeDistance(speed, ACCEL) + CAR_LENGTH + FOLLOW_GAP;
      expect(room).toBeGreaterThan(stopDistance(speed, town.grip));
      const base = initialState(only);
      const from = (gap: number): RunState => ({
        ...base,
        tick: due.tick,
        car: { ...base.car, place: behind(gap), speed, exit: 1 },
      });
      expect(step(only, from(room + speed), []).npcs).toHaveLength(1);
      expect(step(only, from(room + speed - 1), []).npcs).toHaveLength(0);
    });
  },
);

describe("a spawn just past a crossroads", { timeout: 30_000 }, () => {
  const plain = buildLevel(crossroads());
  const SOUTH_IN = 0;
  const NORTH_OUT = 4;
  const LINE = segmentOf(plain, SOUTH_IN).length;

  function appearsAt(
    exit: number,
    backM: number,
    speedKmh = 40,
    o: { lane?: number; spawnKmh?: number; place?: Place } = {},
  ): number {
    const placed = withNpcs(plain, initialState(plain), [
      {
        segmentId: SOUTH_IN,
        pos: LINE - metres(backM),
        kmh: speedKmh,
        exits: [exit],
        lane: o.lane ?? 0,
        ...(o.place && { place: o.place }),
      },
    ]);
    const level: Level = {
      ...placed.level,
      traffic: [
        ...placed.level.traffic,
        {
          tick: 0,
          segmentId: NORTH_OUT,
          lane: 0,
          pos: metres(5),
          mkmh: kmh(o.spawnKmh ?? 40),
          exits: [],
        },
      ],
    };
    let { state } = placed;
    for (let n = 0; n < 900; n++) {
      state = step(level, state, []);
      if (state.npcs.some((npc) => npc.spawn === 1)) return n;
    }
    return -1;
  }

  it("is not held by a vehicle that comes out into the lane beside it", () => {
    expect(appearsAt(2, 3, 60, { lane: 1 })).toBe(0);
    const beside: Place = { kind: "connector", junctionId: 0, id: 6, pos: 0 };
    const inLane: Place = { ...beside, id: 2 };
    expect(appearsAt(2, 3, 60, { lane: 1, place: beside })).toBe(0);
    expect(appearsAt(2, 3, 60, { place: inLane })).toBeGreaterThan(0);
  });

  it("is held only for the stopping distance when the vehicle behind is the faster one", () => {
    const quick = appearsAt(2, 3, 60, { spawnKmh: 60 });
    const slow = appearsAt(2, 3, 60, { spawnKmh: 20 });
    expect(quick).toBeGreaterThan(60);
    expect(appearsAt(2, 18, 60, { spawnKmh: 60 })).toBeGreaterThan(0);
    expect(appearsAt(2, 18, 60, { spawnKmh: 20 })).toBe(0);
    expect(slow).toBeGreaterThan(60);
  });

  it("is not held by a vehicle that turns off to another road", () => {
    expect(appearsAt(1, 3, 60)).toBe(0);
    expect(appearsAt(3, 3, 60)).toBe(0);
  });

  it("is held for a vehicle that comes straight at it, until that one is clear in front", () => {
    const held = appearsAt(2, 3, 60);
    expect(held).toBeGreaterThan(60);
    expect(held).toBeLessThan(400);
    expect(appearsAt(2, 80, 60)).toBe(0);
  });
});
