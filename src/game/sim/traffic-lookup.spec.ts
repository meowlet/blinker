import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  roundabout,
  straightRoad,
  teeJunction,
} from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf } from "./level";
import { FAR } from "./path";
import { initialState } from "./run-state";
import { patchSegment, startInLane, withNpcs } from "./testing";
import {
  differing,
  inside,
  lookupsOf,
  on,
  seen,
  standing,
} from "./testing-lookups";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { metres } from "./units";

const SLOT = CAR_LENGTH + FOLLOW_GAP;
const road = buildLevel(straightRoad());
const tee = buildLevel(teeJunction());
const ring = buildLevel(roundabout());
const LENGTH = segmentOf(road, 0).length;
const STRAIGHT = 4;
const FROM_RING = 3;
const FROM_ARM = 1;

describe("the vehicle ahead, looked up among those at the junction ahead", () => {
  it("is a vehicle that stands exactly at the end of the segment", () => {
    const { looked, first } = seen(road, [
      standing(on(0, LENGTH - metres(20))),
      standing(on(0, LENGTH)),
    ]);
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(20) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is, from the end of a segment, a vehicle inside the junction", () => {
    const { looked, first } = seen(road, [
      standing(on(0, LENGTH)),
      standing(inside(1, 0, metres(1))),
    ]);
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(1) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is, on a connector, a vehicle further along it", () => {
    const { looked, first } = seen(tee, [
      standing(inside(0, STRAIGHT, metres(1))),
      standing(inside(0, STRAIGHT, metres(15))),
    ]);
    expect(first(1, "connector", STRAIGHT)).toMatchObject({
      indexed: metres(14) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is, on a connector, a vehicle whose tail has not left it", () => {
    const { length, to } = connectorOf(junctionOf(tee, 0), STRAIGHT);
    const { looked, first } = seen(tee, [
      standing(inside(0, STRAIGHT, metres(1))),
      standing(on(to, metres(2)), { via: STRAIGHT }),
    ]);
    expect(first(1, "connector", STRAIGHT)).toMatchObject({
      indexed: length + metres(1) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is, from a segment, a vehicle whose tail is still in the junction", () => {
    const arm = segmentOf(ring, 0);
    const { length, to } = connectorOf(junctionOf(ring, arm.to), FROM_ARM);
    const { looked, first } = seen(ring, [
      standing(on(0, arm.length - metres(3), 1), { exits: [0] }),
      standing(on(to, metres(1), 1), { via: FROM_ARM }),
    ]);
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: length + metres(4) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is the player's car, on the same lane", () => {
    const { looked, first } = seen(
      road,
      [standing(on(0, metres(100)))],
      startInLane(road, { pos: metres(130) }),
    );
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(30) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is the player's car coming the other way on the lane it overtakes in", () => {
    const player = startInLane(road, { lane: -1 });
    const oncoming = { ...player.car, place: on(1, metres(100), -1) };
    const { looked, first } = seen(
      road,
      [standing(on(0, LENGTH - metres(150)))],
      {
        ...player,
        car: oncoming,
      },
    );
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(50) + CAR_LENGTH - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is a vehicle that came onto the segment earlier in the same tick", () => {
    const arm = segmentOf(ring, 0);
    const merge = junctionOf(ring, arm.to);
    const { length, to } = connectorOf(merge, FROM_RING);
    const { looked, after, first } = seen(ring, [
      {
        segmentId: 0,
        pos: 0,
        kmh: 20,
        place: inside(arm.to, FROM_RING, length - 1),
      },
      standing(on(0, arm.length - metres(1), 1), { exits: [0] }),
    ]);
    const entered = after[0]?.place;
    expect(entered).toMatchObject({ kind: "segment", id: to, lane: 1 });
    expect(first(2, "segment", to)).toMatchObject({
      indexed: (entered?.pos ?? FAR) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is, during a lane change, a vehicle on the lane it moves to", () => {
    const set = withNpcs(road, initialState(road), [
      standing(on(0, metres(100), 1)),
      standing(on(0, metres(130))),
    ]);
    const laneChange = { to: 0, ticksLeft: 10, solidCrossed: false };
    const npcs = set.state.npcs.map((npc, n) =>
      n === 0 ? { ...npc, laneChange } : npc,
    );
    const { looked } = lookupsOf(set.level, { ...set.state, npcs });
    expect(looked[0]).toMatchObject({
      self: 1,
      indexed: metres(30) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("is found on a segment whose two ends are one junction", () => {
    const loop = patchSegment(road, 0, { to: 0 });
    const { looked, first } = seen(loop, [
      standing(on(0, metres(100))),
      standing(on(0, metres(130))),
    ]);
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(30) - SLOT,
      listed: true,
    });
    expect(differing(looked)).toEqual([]);
  });
});
