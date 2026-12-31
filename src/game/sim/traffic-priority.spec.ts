import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  roundabout,
  teeJunction,
} from "@/game/levels/src/fixtures";

import { junctionOf, segmentOf, type Level } from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import { drive, npcOf, startInLane, withNpcs, type NpcSeed } from "./testing";
import { mustYield } from "./traffic";
import { ACCEL } from "./tuning";
import { kmh, metres, seconds } from "./units";

function priorityTee(): Level {
  const source = teeJunction();
  const [centre, ...ends] = source.nodes;
  if (!centre) throw new Error("no centre");
  const node = { ...centre, control: "priority" as const };
  return buildLevel({
    ...source,
    nodes: [{ ...node, priorityRoad: ["west", "east"] }, ...ends],
  });
}

const tee = priorityTee();
const cross = buildLevel(crossroads({ lights: true }));
const ring = buildLevel(roundabout());
const STEM = 0;
const WEST_IN = 3;
const EAST_IN = 5;

type Through = {
  on: Level;
  from: number;
  lane?: number;
  backM: number;
  kmh: number;
  exit: number | null;
  npc: NpcSeed;
};

function cruiseThrough(o: Through): RunState {
  const road = segmentOf(o.on, o.from);
  const from = startInLane(o.on, { speed: kmh(o.kmh) });
  const place: Place = {
    kind: "segment",
    id: o.from,
    lane: o.lane ?? 0,
    pos: road.length - metres(o.backM),
  };
  const { level, state } = withNpcs(
    o.on,
    { ...from, car: { ...from.car, place, exit: o.exit } },
    [o.npc],
  );
  let next = state;
  for (let n = 0; n < seconds(14) && next.status === "running"; n++)
    next = drive(level, [], 1, next);
  return next;
}

function atLine(level: Level, segmentId: number, o: Partial<NpcSeed>): NpcSeed {
  const pos = segmentOf(level, segmentId).length;
  return { segmentId, pos, kmh: 50, speedKmh: 0, ...o };
}

function distances(from: number, to: number, by: number): number[] {
  const list: number[] = [];
  for (let d = from; d <= to; d += by) list.push(d);
  return list;
}

function crashes(runs: [number, RunState][]): number[] {
  return runs.filter(([, end]) => end.status === "crashed").map(([d]) => d);
}

describe("a car that drives along a priority road at the limit and never brakes", () => {
  const LEFT = 1;
  const RIGHT = 2;
  const turns: [string, number, number, number][] = [
    ["left across it", WEST_IN, 1, LEFT],
    ["left into its lane", EAST_IN, 2, LEFT],
    ["right into its lane", WEST_IN, 1, RIGHT],
    ["right, away from it", EAST_IN, 2, RIGHT],
  ];

  it.each(turns)(
    "is never hit by a vehicle that turns %s from the minor road",
    (_, from, exit, npcExit) => {
      for (const speed of [40, 50]) {
        const runs = distances(6, 120, 2).map((backM): [number, RunState] => [
          backM,
          cruiseThrough({
            on: tee,
            from,
            backM,
            kmh: speed,
            exit,
            npc: atLine(tee, STEM, { exits: [npcExit] }),
          }),
        ]);
        expect(crashes(runs)).toEqual([]);
      }
    },
  );

  it("is not hit by one that rolls up to the line either", () => {
    const runs = distances(6, 150, 3).map((backM): [number, RunState] => [
      backM,
      cruiseThrough({
        on: tee,
        from: WEST_IN,
        backM,
        kmh: 50,
        exit: 1,
        npc: {
          segmentId: STEM,
          pos: segmentOf(tee, STEM).length - metres(40),
          kmh: 40,
          exits: [LEFT],
        },
      }),
    ]);
    expect(crashes(runs)).toEqual([]);
  });
});

describe("a car that goes straight on at a green light and never brakes", () => {
  it.each([30, 50])(
    "is never hit by an oncoming vehicle that turns left, at %i km/h",
    (speed) => {
      for (const npc of [
        atLine(cross, 5, { exits: [1], kmh: 30 }),
        {
          segmentId: 5,
          pos: segmentOf(cross, 5).length - metres(40),
          kmh: 30,
          exits: [1],
        },
      ]) {
        const runs = distances(2, 60, 2).map((backM): [number, RunState] => [
          backM,
          cruiseThrough({
            on: cross,
            from: 0,
            backM,
            kmh: speed,
            exit: 2,
            npc,
          }),
        ]);
        expect(crashes(runs)).toEqual([]);
      }
    },
  );
});

describe("a car that drives round the ring and never brakes", () => {
  const RING = [11, 10];
  const cases: [number, number, number][] = [
    [30, 1, 0],
    [50, 1, 0],
    [30, 0, 1],
    [50, 0, 1],
    [30, 0, 0],
    [30, 1, 1],
  ];

  it.each(cases)(
    "at %i km/h in lane %i is never hit by a vehicle that enters from lane %i",
    (speed, lane, entryLane) => {
      for (const from of RING) {
        const runs = distances(1, 21, 1).map((backM): [number, RunState] => [
          backM,
          cruiseThrough({
            on: ring,
            from,
            lane,
            backM,
            kmh: speed,
            exit: 0,
            npc: atLine(ring, 0, { lane: entryLane, exits: [0, 0, 0, 0, 0] }),
          }),
        ]);
        expect(crashes(runs)).toEqual([]);
      }
    },
  );
});

describe("the gap a vehicle leaves", () => {
  const junction = junctionOf(ring, 0);
  const entry = junction.connectors[0];
  const speed = kmh(30);
  const onRing = (toLine: number): Place => ({
    kind: "segment",
    id: 11,
    lane: 0,
    pos: segmentOf(ring, 11).length - toLine,
  });

  it("is 120 ticks in the rule the player is held to", () => {
    if (!entry) throw new Error("no entry");
    const inside = [{ place: onRing(speed * 120), speed }];
    const outside = [{ place: onRing(speed * 120 + 1), speed }];
    expect(mustYield(ring, junction, entry, inside)).toBe(true);
    expect(mustYield(ring, junction, entry, outside)).toBe(false);
    expect(mustYield(ring, junction, entry, outside, -1, 300)).toBe(true);
  });

  it("looks back over the connector and the segment before", () => {
    if (!entry) throw new Error("no entry");
    const before: Place = { kind: "connector", junctionId: 3, id: 2, pos: 0 };
    const toLine =
      (junctionOf(ring, 3).connectors[2]?.length ?? 0) +
      segmentOf(ring, 11).length;
    const ticks = Math.ceil(toLine / speed);
    const others = [{ place: before, speed }];
    expect(mustYield(ring, junction, entry, others, -1, ticks)).toBe(true);
    expect(mustYield(ring, junction, entry, others, -1, ticks - 1)).toBe(false);
    const upstream: Place = {
      kind: "segment",
      id: 10,
      lane: 0,
      pos: segmentOf(ring, 10).length,
    };
    const further = [{ place: upstream, speed }];
    expect(mustYield(ring, junction, entry, further, -1, ticks)).toBe(true);
    expect(mustYield(ring, junction, entry, further, -1, ticks - 1)).toBe(
      false,
    );
  });

  const slow = kmh(15);

  function entering(carToLine: number): RunState {
    const from = initialState(ring);
    const car = { ...from.car, place: onRing(carToLine), speed: slow, exit: 0 };
    const { level, state } = withNpcs(ring, { ...from, car }, [
      atLine(ring, 0, { lane: 1, exits: [0] }),
    ]);
    return drive(level, [], 1, state);
  }

  it("is 300 ticks for a vehicle that pulls out itself", () => {
    const waits = entering(slow * 301);
    expect(npcOf(waits).speed).toBe(0);
    const goes = entering(slow * 301 + 1);
    expect(npcOf(goes).speed).toBe(ACCEL);
  });
});
