import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { stopDistance } from "./speed";
import { patchSegment, startInLane, withNpcs, type NpcSeed } from "./testing";
import { laneOf, watchLanes } from "./testing-npc-lanes";
import {
  CAR_LENGTH,
  FOLLOW_GAP,
  NPC_LANE_REST_TICKS,
  NPC_LANE_WAIT_TICKS,
} from "./tuning";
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
  const wide = buildLevel(straightRoad({ lanes: 3, limitKmh: 100 }));
  const NPC_KMH = 50;
  const ownStop = stopDistance(kmh(NPC_KMH), plain.grip);

  type Player = { lane: number; pos: number; kmh: number; segmentId?: number };

  function changes(player: Player, level = plain, npcLane = RIGHT): boolean {
    const start = startInLane(level, {
      lane: player.lane,
      pos: player.pos,
      speed: kmh(player.kmh),
    });
    const { place } = start.car;
    if (place.kind !== "segment") throw new Error("not on a segment");
    const car = {
      ...start.car,
      place: { ...place, id: player.segmentId ?? place.id },
    };
    const seeds = pair(100, NPC_KMH).map((seed) => ({
      ...seed,
      lane: npcLane,
    }));
    const { level: busy, state } = withNpcs(level, { ...start, car }, seeds);
    const npcs = state.npcs.map((npc) =>
      npc.spawn === 0
        ? { ...npc, laneIntent: { side: "left" as const, ticksLeft: 0 } }
        : npc,
    );
    return watchLanes(busy, { ...state, npcs }, 1).began.has(0);
  }

  const beside = (back: number, playerKmh: number): Player => ({
    lane: ONCOMING,
    pos: AT - back,
    kmh: playerKmh,
  });

  it("waits while the player overtakes in the oncoming lane within the longer stopping distance of the two", () => {
    const reach = stopDistance(kmh(90), plain.grip) + SLOT;
    expect(changes(beside(reach - metres(2), 90))).toBe(false);
    expect(changes(beside(0, 90))).toBe(false);
    expect(changes(beside(-reach + metres(2), 90))).toBe(false);
  });

  it("measures that reach by its own speed when the player is slower or stands", () => {
    for (const playerKmh of [0, 20]) {
      expect(changes(beside(ownStop + SLOT - metres(2), playerKmh))).toBe(
        false,
      );
      expect(changes(beside(-ownStop - SLOT + metres(2), playerKmh))).toBe(
        false,
      );
      expect(changes(beside(ownStop + SLOT + metres(2), playerKmh))).toBe(true);
    }
  });

  it("goes when the player in the oncoming lane is further behind or ahead, or on the kerb", () => {
    const reach = stopDistance(kmh(90), plain.grip) + SLOT;
    expect(changes(beside(reach + metres(2), 90))).toBe(true);
    expect(changes(beside(-reach - metres(3), 90))).toBe(true);
    expect(changes({ lane: 2, pos: AT, kmh: 90 })).toBe(true);
  });

  it("does not wait for it when it moves from the third lane to the second", () => {
    expect(changes(beside(0, 90), wide, 2)).toBe(true);
    expect(changes(beside(0, 90), wide, 1)).toBe(false);
  });

  describe.each([30, 60, 90])(
    "with the player coming towards it at %i km/h on its side of the line",
    (playerKmh) => {
      const { length, oppositeId } = segmentOf(plain, 0);
      const reach = ownStop + stopDistance(kmh(playerKmh), plain.grip) + SLOT;
      const facing = (gap: number): Player => ({
        lane: ONCOMING,
        pos: length - AT - gap,
        kmh: playerKmh,
        segmentId: oppositeId ?? -1,
      });

      it("waits while the gap is under both stopping distances and a slot", () => {
        expect(changes(facing(reach - metres(2)))).toBe(false);
        expect(changes(facing(metres(20)))).toBe(false);
        expect(changes(facing(0))).toBe(false);
      });

      it("goes when the player is further away, or has passed", () => {
        expect(changes(facing(reach + metres(2)))).toBe(true);
        expect(changes(facing(-SLOT - metres(8)))).toBe(true);
      });
    },
  );
});

describe("the patience of a vehicle that signals", () => {
  it("is 5 seconds of waiting and 10 seconds of rest", () => {
    expect(NPC_LANE_WAIT_TICKS).toBe(300);
    expect(NPC_LANE_REST_TICKS).toBe(600);
  });
});
