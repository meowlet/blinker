import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Level, TrafficSpawn } from "./level";
import { initialState, type RunState } from "./run-state";
import { drive, npcOf, startInLane, withNpcs } from "./testing";
import { ACCEL, CAR_LENGTH } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lanes: 1 }));
const SPOT = metres(100);
const FREE = CAR_LENGTH + metres(5);

function spawning(...ticks: number[]): Level {
  const traffic: TrafficSpawn[] = ticks.map((tick) => ({
    kind: "car",
    tick,
    segmentId: 0,
    lane: 0,
    pos: SPOT,
    mkmh: kmh(40),
    exits: [],
  }));
  return { ...road, traffic };
}

function carAt(level: Level, pos: number): RunState {
  return startInLane(level, { pos });
}

describe("a spawn whose spot is taken", () => {
  it("waits while the car stands on it, and the run goes on", () => {
    const level = spawning(10);
    const state = drive(level, [], seconds(5), carAt(level, SPOT + metres(1)));
    expect(state.status).toBe("running");
    expect(state.npcs).toEqual([]);
    expect(state.waiting).toEqual([0]);
  });

  it("waits while the car is within the follow gap in front of it or behind it", () => {
    const level = spawning(10);
    for (const pos of [SPOT + FREE - 1, SPOT - FREE + 1]) {
      const state = drive(level, [], 20, carAt(level, pos));
      expect(state.npcs).toEqual([]);
    }
    for (const pos of [SPOT + FREE, SPOT - FREE]) {
      const state = drive(level, [], 11, carAt(level, pos));
      expect(state.npcs).toHaveLength(1);
      expect(state.waiting).toEqual([]);
    }
  });

  it("appears on the first tick the spot is free", () => {
    const level = spawning(10);
    const blocked = drive(level, [], 60, carAt(level, SPOT));
    const cleared = { ...blocked, car: initialState(level).car };
    const state = drive(level, [], 1, cleared);
    expect(state.waiting).toEqual([]);
    expect(npcOf(state)).toMatchObject({ speed: 0, place: { pos: SPOT } });
  });

  it("lets the earlier of two spawns go first and the later one follow at the gap", () => {
    const level = spawning(10, 10, 200);
    const first = drive(level, [], 11, initialState(level));
    expect(first.npcs.map((npc) => npc.spawn)).toEqual([0]);
    expect(first.waiting).toEqual([1]);
    let state = first;
    for (let n = 0; n < 600 && state.npcs.length < 2; n++)
      state = drive(level, [], 1, state);
    expect(state.npcs.map((npc) => npc.spawn)).toEqual([0, 1]);
    expect(npcOf(state, 0).place.pos - SPOT).toBeGreaterThanOrEqual(FREE);
    expect(npcOf(state, 0).place.pos - SPOT).toBeLessThan(FREE + kmh(40));
    const all = drive(level, [], seconds(10), state);
    expect(all.npcs.map((npc) => npc.spawn)).toEqual([0, 1, 2]);
    expect(all.waiting).toEqual([]);
  });

  it("lets a spawn that has waited go before one that is due on the same tick", () => {
    const level = spawning(20, 10);
    const blocked = drive(level, [], 20, carAt(level, SPOT));
    expect(blocked.waiting).toEqual([1]);
    expect(blocked.tick).toBe(20);
    const cleared = { ...blocked, car: initialState(level).car };
    const state = drive(level, [], 1, cleared);
    expect(state.npcs.map((npc) => npc.spawn)).toEqual([1]);
    expect(state.waiting).toEqual([0]);
  });

  it("keeps the same list while nothing waits", () => {
    const level = spawning(10);
    const before = initialState(level);
    expect(drive(level, [], 5, before).waiting).toBe(before.waiting);
  });
});

describe("a vehicle that leaves the map", () => {
  it("is out of the way of the one behind it on that very tick", () => {
    const length = road.segments[0]?.length ?? 0;
    const { level, state } = withNpcs(road, initialState(road), [
      { segmentId: 0, pos: length - metres(30), kmh: 20 },
      { segmentId: 0, pos: length - metres(50), kmh: 50 },
    ]);
    let before = state;
    let after = drive(level, [], 1, before);
    for (let n = 0; n < 1200 && after.npcs.length === 2; n++) {
      before = after;
      after = drive(level, [], 1, before);
    }
    expect(after.npcs).toHaveLength(1);
    expect(npcOf(before, 1).speed).toBeLessThan(kmh(30));
    expect(npcOf(after, 0).spawn).toBe(1);
    expect(npcOf(after, 0).speed).toBe(npcOf(before, 1).speed + ACCEL);
  });
});
