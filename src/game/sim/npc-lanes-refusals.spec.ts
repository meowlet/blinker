import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { stopDistance } from "./speed";
import { patchSegment, startInLane, withNpcs, type NpcSeed } from "./testing";
import { laneOf, watchLanes } from "./testing-npc-lanes";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lanes: 2, limitKmh: 80 }));
const fast = buildLevel(straightRoad({ lanes: 2, limitKmh: 100 }));
const LEFT = 0;
const RIGHT = 1;
const ONCOMING = -1;
const AT = metres(100);
const BEHIND = metres(25);
const LONG = seconds(12);
const SLOT = CAR_LENGTH + FOLLOW_GAP;

function pair(cruise: number, leaderKmh: number, o: Partial<NpcSeed> = {}) {
  const at = o.pos ?? AT;
  const follower = { segmentId: 0, lane: RIGHT, kmh: cruise, ...o, pos: at };
  const speedKmh = o.speedKmh ?? leaderKmh;
  return [
    { ...follower, speedKmh },
    { segmentId: 0, lane: RIGHT, pos: at + BEHIND, kmh: leaderKmh },
  ];
}

function seen(level: typeof road, seeds: NpcSeed[], ticks = LONG) {
  const start = withNpcs(level, startInLane(level, { lane: 2 }), seeds);
  return watchLanes(start.level, start.state, ticks);
}

describe("a held-up vehicle that stays in its lane", () => {
  it("is one that cruises under 60 km/h", () => {
    expect(seen(road, pair(59, 30)).signalled.size).toBe(0);
    expect(seen(road, pair(60, 30)).began.get(0)).toBe(61);
  });

  it("is one whose left lane ends further along the segment", () => {
    const laneEnds = [{ lane: LEFT, at: metres(700) }];
    const narrowing = patchSegment(road, 0, { laneEnds });
    const run = seen(narrowing, pair(80, 40), seconds(40));
    expect(run.signalled.size).toBe(0);
    expect(laneOf(run.state, 0)).toBe(RIGHT);
    const behindIt = patchSegment(road, 0, {
      laneEnds: [{ lane: LEFT, at: metres(50) }],
    });
    expect(seen(behindIt, pair(80, 40)).began.get(0)).toBe(61);
  });

  it("is one on a curve that holds it to its leader's speed", () => {
    const curves = [{ from: 0, to: metres(900), safeMkmh: kmh(50) }];
    const curved = patchSegment(road, 0, { curves });
    expect(seen(curved, pair(80, 45)).signalled.size).toBe(0);
    expect(seen(road, pair(80, 45)).began.get(0)).toBe(61);
  });

  it("is one closer to the end than its stopping distance plus the change, at 80 km/h", () => {
    const { length } = segmentOf(fast, 0);
    const needed = stopDistance(kmh(80), fast.grip) + kmh(80) * 60;
    expect(needed).toBeGreaterThan(metres(80));
    const near = pair(100, 80, { pos: length - needed + metres(5) });
    expect(seen(fast, near, 1).signalled.size).toBe(0);
    const earlier = pair(100, 80, { pos: length - needed - metres(40) });
    expect(seen(fast, earlier, 1).signalled.get(0)).toBe(1);
  });

  it("is one whose slow leader is further ahead than its stopping distance", () => {
    const far = stopDistance(kmh(80), road.grip) + SLOT + metres(20);
    const [follower] = pair(80, 40, { speedKmh: 50 });
    if (!follower) throw new Error("no follower");
    const lorry = { segmentId: 0, lane: RIGHT, pos: AT + far, kmh: 40 };
    expect(seen(road, [follower, lorry], 5).signalled.size).toBe(0);
    const near = { ...lorry, pos: AT + far - metres(25) };
    expect(seen(road, [follower, near], 5).signalled.get(0)).toBe(1);
  });
});

describe("a vehicle that wants the lane next to the centre line", () => {
  const plain = buildLevel(straightRoad({ lanes: 2, limitKmh: 100 }));

  function changes(playerLane: number, back: number): boolean {
    const car = startInLane(plain, {
      lane: playerLane,
      pos: AT - back,
      speed: kmh(90),
    });
    const { level, state } = withNpcs(plain, car, pair(100, 50));
    const npcs = state.npcs.map((npc) =>
      npc.spawn === 0
        ? { ...npc, laneIntent: { side: "left" as const, ticksLeft: 0 } }
        : npc,
    );
    const run = watchLanes(level, { ...state, npcs }, 1);
    return run.began.has(0);
  }

  it("waits while the player overtakes in the oncoming lane within stopping distance", () => {
    const reach = stopDistance(kmh(90), plain.grip) + SLOT;
    expect(changes(ONCOMING, reach - metres(2))).toBe(false);
    expect(changes(ONCOMING, 0)).toBe(false);
    expect(changes(ONCOMING, -reach + metres(2))).toBe(false);
  });

  it("goes when the player in the oncoming lane is further away, or on the kerb", () => {
    const reach = stopDistance(kmh(90), plain.grip) + SLOT;
    expect(changes(ONCOMING, reach + metres(2))).toBe(true);
    expect(changes(2, 0)).toBe(true);
  });
});
