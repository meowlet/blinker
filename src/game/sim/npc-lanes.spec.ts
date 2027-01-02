import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { initialState } from "./run-state";
import { patchSegment, withNpcs, type NpcSeed } from "./testing";
import { laneOf, watchLanes } from "./testing-npc-lanes";
import { NPC_LANE_REST_TICKS, NPC_LANE_WAIT_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lanes: 2, limitKmh: 80 }));
const LEFT = 0;
const RIGHT = 1;
const AT = metres(100);
const BEHIND = metres(25);
const QUEUED = metres(9.5);
const LONG = seconds(12);

function pair(
  leaderKmh: number,
  o: Partial<NpcSeed> = {},
  behind = BEHIND,
): NpcSeed[] {
  const speedKmh = Math.min(leaderKmh, 80);
  return [
    { segmentId: 0, lane: RIGHT, pos: AT, kmh: 80, speedKmh, ...o },
    {
      segmentId: 0,
      lane: o.lane ?? RIGHT,
      pos: (o.pos ?? AT) + behind,
      kmh: leaderKmh,
    },
  ];
}

function held(level = road, seeds = pair(40)) {
  return withNpcs(level, initialState(level), seeds);
}

describe("a vehicle held up behind a slower one", () => {
  it("signals for 60 ticks, then takes 60 ticks to reach the left lane", () => {
    const { level, state } = held();
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.get(0)).toBe(1);
    expect(seen.began.get(0)).toBe(61);
    expect(seen.arrived.get(0)).toBe(121);
    expect(laneOf(seen.state, 0)).toBe(LEFT);
    expect(laneOf(seen.state, 1)).toBe(RIGHT);
    expect(seen.overlaps).toEqual([]);
  });

  it("stays when its leader is less than 10 km/h under what it wants", () => {
    const { level, state } = held(road, pair(71));
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.size).toBe(0);
    expect(laneOf(seen.state, 0)).toBe(RIGHT);
    const slower = held(road, pair(69));
    expect(watchLanes(slower.level, slower.state, LONG).began.get(0)).toBe(61);
  });

  it("stays in a queue that moves under 20 km/h", () => {
    const { level, state } = held(road, pair(19, {}, QUEUED));
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.size).toBe(0);
    const faster = held(road, pair(21, {}, QUEUED));
    expect(watchLanes(faster.level, faster.state, LONG).began.has(0)).toBe(
      true,
    );
  });

  it("stays before a solid line it would reach during the change", () => {
    const solid = [{ boundary: RIGHT, from: AT + metres(20), to: metres(600) }];
    const { level, state } = held(patchSegment(road, 0, { solid }));
    const seen = watchLanes(level, state, LONG);
    expect(seen.began.size).toBe(0);
    expect(laneOf(seen.state, 0)).toBe(RIGHT);
  });

  it("stays within 60 m of the end of the segment", () => {
    const { length } = segmentOf(road, 0);
    const near = pair(40, { pos: length - metres(70) });
    const { level, state } = held(road, near);
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.get(0)).toBe(1);
    expect(seen.began.size).toBe(0);
    const earlier = held(road, pair(40, { pos: length - metres(150) }));
    const moved = watchLanes(earlier.level, earlier.state, LONG);
    expect(moved.began.get(0)).toBe(61);
  });

  it("never moves into the oncoming lane or onto the kerb lane", () => {
    const { level, state } = held(road, pair(40, { lane: LEFT }));
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.size).toBe(0);
    expect(laneOf(seen.state, 0)).toBe(LEFT);
  });

  it("never changes lane on a ring segment", () => {
    const { level, state } = held(patchSegment(road, 0, { ring: true }));
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.size).toBe(0);
    expect(laneOf(seen.state, 0)).toBe(RIGHT);
  });

  it("drops the signal when its leader speeds up", () => {
    const { level, state } = held();
    const signalling = watchLanes(level, state, 30).state;
    expect(signalling.npcs[0]?.laneIntent).toEqual({
      side: "left",
      ticksLeft: 30,
    });
    const fast = held(road, pair(80)).level;
    const npcs = signalling.npcs.map((npc) =>
      npc.spawn === 1 ? { ...npc, speed: kmh(80) } : npc,
    );
    const seen = watchLanes(fast, { ...signalling, npcs }, LONG);
    expect(seen.state.npcs[0]?.laneIntent).toBeNull();
    expect(seen.began.size).toBe(0);
  });

  it("keeps the signal on while the spot beside it is taken, gives up after 5 more seconds and rests for 10", () => {
    const beside: NpcSeed = { segmentId: 0, lane: LEFT, pos: AT, kmh: 40 };
    const { level, state } = held(road, [...pair(40), beside]);
    const waiting = watchLanes(level, state, 60 + NPC_LANE_WAIT_TICKS);
    expect(waiting.state.npcs[0]?.laneIntent).toEqual({
      side: "left",
      ticksLeft: -NPC_LANE_WAIT_TICKS,
    });
    const rested = watchLanes(level, waiting.state, 1).state;
    expect(rested.npcs[0]?.laneIntent).toBeNull();
    expect(rested.npcs[0]?.laneRest).toBe(NPC_LANE_REST_TICKS);
    const resting = watchLanes(level, rested, NPC_LANE_REST_TICKS);
    expect(resting.signalled.size).toBe(0);
    expect(resting.state.npcs[0]?.laneRest).toBe(0);
    const again = watchLanes(level, resting.state, 1);
    expect(again.signalled.get(0)).toBe(1);
    expect(again.began.size + resting.began.size + waiting.began.size).toBe(0);
  });

  it("waits for room behind the vehicle ahead in the left lane", () => {
    const ahead = (gapM: number): NpcSeed => ({
      segmentId: 0,
      lane: LEFT,
      pos: AT + metres(9.5 + gapM),
      kmh: 40,
    });
    const close = held(road, [...pair(40), ahead(14)]);
    expect(watchLanes(close.level, close.state, LONG).began.size).toBe(0);
    const clear = held(road, [...pair(40), ahead(17)]);
    expect(watchLanes(clear.level, clear.state, LONG).began.get(0)).toBe(61);
  });

  it("follows the nearer leader of both lanes while it changes", () => {
    const slow: NpcSeed = {
      segmentId: 0,
      lane: LEFT,
      pos: AT + metres(45),
      kmh: 25,
    };
    const { level, state } = held(road, [...pair(40), slow]);
    const seen = watchLanes(level, state, LONG);
    expect(seen.began.get(0)).toBe(61);
    expect(seen.overlaps).toEqual([]);
    expect(seen.state.npcs[0]?.speed).toBeLessThan(kmh(30));
    expect(seen.hardestBrake).toBeLessThanOrEqual(240);
  });

  it("brakes gently for a crawler in the lane it is moving into, from the first tick of the change", () => {
    const seeds: NpcSeed[] = [
      { segmentId: 0, lane: RIGHT, pos: AT, kmh: 80, speedKmh: 40 },
      { segmentId: 0, lane: LEFT, pos: AT + metres(26), kmh: 5 },
    ];
    const { level, state } = held(road, seeds);
    const laneChange = { to: LEFT, ticksLeft: 60, solidCrossed: false };
    const npcs = state.npcs.map((npc) =>
      npc.spawn === 0 ? { ...npc, laneChange } : npc,
    );
    const seen = watchLanes(level, { ...state, npcs }, LONG);
    expect(seen.arrived.get(0)).toBe(60);
    expect(seen.overlaps).toEqual([]);
    expect(seen.hardestBrake).toBeLessThanOrEqual(240);
  });

  it("does not signal before it has itself been slowed", () => {
    const seeds: NpcSeed[] = [
      { segmentId: 0, lane: RIGHT, pos: AT, kmh: 80 },
      { segmentId: 0, lane: RIGHT, pos: AT + metres(60), kmh: 40 },
    ];
    const { level, state } = held(road, seeds);
    const seen = watchLanes(level, state, LONG);
    expect(seen.signalled.get(0)).toBeGreaterThan(10);
    expect(seen.began.has(0)).toBe(true);
  });

  it("lets the vehicle with the lower index go first when two want the same spot", () => {
    const second: NpcSeed = {
      segmentId: 0,
      lane: RIGHT,
      pos: AT - metres(10),
      kmh: 80,
      speedKmh: 40,
    };
    const [first, lorry] = pair(40);
    if (!first || !lorry) throw new Error("no pair");
    const { level, state } = held(road, [first, second, lorry]);
    const seen = watchLanes(level, state, seconds(30));
    expect(seen.began.get(0)).toBe(61);
    expect(seen.began.get(1)).toBeGreaterThan(61);
    expect(seen.overlaps).toEqual([]);
  });

  it("gives the same states tick by tick when run twice", () => {
    const { level, state } = held();
    const once = watchLanes(level, state, LONG).state;
    const twice = watchLanes(level, state, LONG).state;
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
  });
});
