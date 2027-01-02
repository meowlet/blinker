import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level, type TrafficSpawn } from "./level";
import { initialState, type RunState } from "./run-state";
import { drive, driveUntil, npcOf, withNpcs } from "./testing";
import { ACCEL } from "./tuning";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ lanes: 1 }));
const cross = buildLevel(crossroads());
const EAST_IN = 3;
const EXITS = { uturn: 0, left: 1, straight: 2, right: 3 };

function spawning(level: Level, spawn: Partial<TrafficSpawn>): Level {
  const full = {
    kind: "car" as const,
    tick: 0,
    segmentId: 0,
    lane: 0,
    pos: metres(100),
    mkmh: kmh(40),
    exits: [],
    ...spawn,
  };
  return { ...level, traffic: [full] };
}

function trail(level: Level, from: RunState, ticks: number): string[] {
  const seen: string[] = [];
  let state = from;
  for (let n = 0; n < ticks && (n === 0 || state.npcs.length > 0); n++) {
    state = drive(level, [], 1, state);
    const place = state.npcs[0]?.place;
    const at = place ? `${place.kind} ${place.id}` : "gone";
    if (seen.at(-1) !== at) seen.push(at);
  }
  return seen;
}

describe("a spawn", () => {
  const level = spawning(road, { tick: 30 });

  it("is absent before its tick", () => {
    expect(drive(level, [], 30, initialState(level)).npcs).toEqual([]);
  });

  it("appears at its tick, standing at its place", () => {
    expect(drive(level, [], 31, initialState(level)).npcs).toEqual([
      {
        place: { kind: "segment", id: 0, lane: 0, pos: metres(100) },
        speed: 0,
        via: null,
        spawn: 0,
        exitIndex: 0,
        couldStopOnYellow: null,
        laneChange: null,
        laneIntent: null,
        laneRest: 0,
      },
    ]);
  });

  it("appears once", () => {
    expect(drive(level, [], 200, initialState(level)).npcs).toHaveLength(1);
  });

  it("keeps the vehicles in the order they appeared", () => {
    const two = {
      ...road,
      traffic: [
        { ...npcSpawn(level), tick: 50, pos: metres(300) },
        { ...npcSpawn(level), tick: 10 },
        { ...npcSpawn(level), tick: 10, pos: metres(200) },
      ],
    };
    const state = drive(two, [], 100, initialState(two));
    expect(state.npcs.map((npc) => npc.spawn)).toEqual([1, 2, 0]);
  });
});

function npcSpawn(level: Level): TrafficSpawn {
  const [spawn] = level.traffic;
  if (!spawn) throw new Error("the level has no traffic");
  return spawn;
}

describe("the speed of a vehicle", () => {
  const level = spawning(road, {});

  it("rises by ACCEL a tick", () => {
    const state = drive(level, [], 3, initialState(level));
    expect(npcOf(state).speed).toBe(2 * ACCEL);
    expect(npcOf(state).place.pos).toBe(metres(100) + 3 * ACCEL);
  });

  it("stops rising at its own speed", () => {
    const state = drive(level, [], 600, initialState(level));
    expect(npcOf(state).speed).toBe(kmh(40));
  });
});

describe("the route of a vehicle", () => {
  const near = segmentOf(cross, EAST_IN).length - metres(30);

  it("takes the exit of its list at the junction, into the lane the connector leads to", () => {
    const level = spawning(cross, {
      segmentId: EAST_IN,
      pos: near,
      exits: [EXITS.left],
    });
    const state = driveUntil(
      level,
      initialState(level),
      (s) => s.npcs[0]?.place.kind === "segment" && s.npcs[0].place.id !== 3,
    );
    expect(npcOf(state)).toMatchObject({
      place: { kind: "segment", id: 4, lane: 0 },
      exitIndex: 1,
    });
    expect(state.penalties).toEqual([]);
  });

  it("uses one entry of the list at each junction, then leaves at the end of the segment", () => {
    const level = spawning(cross, {
      segmentId: EAST_IN,
      pos: near,
      mkmh: kmh(50),
      exits: [EXITS.straight, 0],
    });
    expect(trail(level, initialState(level), 6000)).toEqual([
      "segment 3",
      "connector 10",
      "segment 6",
      "connector 0",
      "segment 7",
      "gone",
    ]);
  });

  it("drives to the very end of its last segment at full speed", () => {
    const level = spawning(cross, { segmentId: EAST_IN });
    const last = driveUntil(
      level,
      initialState(level),
      (s) => drive(level, [], 1, s).npcs.length === 0,
    );
    expect(npcOf(last).speed).toBe(kmh(40));
    expect(npcOf(last).place.pos).toBeGreaterThan(
      segmentOf(cross, EAST_IN).length - kmh(40),
    );
  });
});

describe("step with traffic", () => {
  function frozen<T>(value: T): T {
    if (typeof value === "object" && value !== null) {
      Object.values(value).forEach(frozen);
      Object.freeze(value);
    }
    return value;
  }

  it("changes neither the state nor the level it was given", () => {
    const placed = withNpcs(cross, initialState(cross), [
      { segmentId: EAST_IN, pos: near(), kmh: 50, exits: [EXITS.left] },
      { segmentId: EAST_IN, pos: near() - metres(20), kmh: 50 },
    ]);
    const level = frozen(placed.level);
    const state = frozen(placed.state);
    const before = JSON.stringify(state);
    let next = state;
    for (let n = 0; n < 400; n++) next = drive(level, [], 1, next);
    expect(JSON.stringify(state)).toBe(before);
    expect(next.npcs).not.toBe(state.npcs);
  });

  it("gives the same run twice", () => {
    const { level, state } = withNpcs(cross, initialState(cross), [
      { segmentId: EAST_IN, pos: near(), kmh: 50, exits: [EXITS.left] },
      { segmentId: 5, pos: near(), kmh: 35, exits: [EXITS.straight] },
    ]);
    expect(JSON.stringify(drive(level, [], 900, state))).toBe(
      JSON.stringify(drive(level, [], 900, state)),
    );
  });

  function near(): number {
    return segmentOf(cross, EAST_IN).length - metres(30);
  }
});
