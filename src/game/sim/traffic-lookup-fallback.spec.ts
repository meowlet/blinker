import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  roundabout,
  straightRoad,
  teeJunction,
} from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import { patchSegment, startInLane } from "./testing";
import { differing, inside, on, seen, standing } from "./testing-lookups";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { metres } from "./units";

const SLOT = CAR_LENGTH + FOLLOW_GAP;
const road = buildLevel(straightRoad());
const tee = buildLevel(teeJunction());
const ring = buildLevel(roundabout());
const LENGTH = segmentOf(road, 0).length;
const STRAIGHT = 4;
const FROM_ARM = 1;

describe("a level the junctions cannot list: every vehicle is scanned", () => {
  it("when a connector leads onto a segment that starts at another junction", () => {
    const { length, to } = connectorOf(junctionOf(tee, 0), STRAIGHT);
    const moved = patchSegment(tee, to, { from: 2 });
    const { looked, first } = seen(moved, [
      standing(inside(0, STRAIGHT, metres(1))),
      standing(on(to, metres(2)), { via: STRAIGHT }),
    ]);
    expect(first(1, "connector", STRAIGHT)).toMatchObject({
      indexed: length + metres(1) - SLOT,
      listed: false,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("when the opposite segment does not touch the junction ahead", () => {
    const apart = patchSegment(road, 1, { from: 0 });
    const player = startInLane(apart, { lane: -1 });
    const oncoming = { ...player.car, place: on(1, metres(100), -1) };
    const { looked, first } = seen(
      apart,
      [standing(on(0, LENGTH - metres(150)))],
      {
        ...player,
        car: oncoming,
      },
    );
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: metres(50) + CAR_LENGTH - SLOT,
      listed: false,
    });
    expect(differing(looked)).toEqual([]);
  });

  it("when a junction is stored under another id", () => {
    const arm = segmentOf(ring, 0);
    const { length, to } = connectorOf(junctionOf(ring, arm.to), FROM_ARM);
    const renamed: Level = {
      ...patchSegment(ring, to, { from: 2 }),
      junctions: ring.junctions.map((junction, index) =>
        index === arm.to ? { ...junction, id: 2 } : junction,
      ),
    };
    const { looked, first } = seen(renamed, [
      standing(on(0, arm.length - metres(3), 1), { exits: [0] }),
      standing(on(to, metres(1), 1), { via: FROM_ARM }),
    ]);
    expect(first(1, "segment", 0)).toMatchObject({
      indexed: length + metres(4) - SLOT,
      listed: false,
    });
    expect(differing(looked)).toEqual([]);
  });
});
