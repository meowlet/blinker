import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad, teeJunction } from "@/game/levels/src/fixtures";

import type { Body } from "./collision";
import { patchSegment } from "./testing";
import { inside, on } from "./testing-lookups";
import {
  listByJunction,
  listedNear,
  relist,
  type ByJunction,
} from "./traffic-near";
import { metres } from "./units";

const road = buildLevel(straightRoad());
const tee = buildLevel(teeJunction());
const STRAIGHT = 4;

function at(place: Body["place"]): Body {
  return { place, speed: 0 };
}

function under(near: ByJunction, junction: number): number[] {
  return [...(near[junction] ?? [])].sort((a, b) => a - b);
}

describe("vehicles listed by junction", () => {
  it("has a vehicle on a segment under both ends of it", () => {
    const near = listByJunction(tee, [at(on(4, metres(10)))]);
    expect([0, 1, 2, 3].map((id) => under(near, id))).toEqual([
      [0],
      [],
      [],
      [0],
    ]);
  });

  it("has a vehicle on a connector under its junction, once", () => {
    const near = listByJunction(tee, [at(inside(0, STRAIGHT, 0))]);
    expect([0, 1, 2, 3].map((id) => under(near, id))).toEqual([
      [0],
      [],
      [],
      [],
    ]);
  });

  it("has a vehicle once on a segment whose two ends are one junction", () => {
    const loop = patchSegment(road, 0, { to: 0 });
    const near = listByJunction(loop, [at(on(0, 0))]);
    expect(near[0]).toEqual([0]);
    expect(under(near, 1)).toEqual([]);
  });

  it("has neither a missing vehicle nor one on a segment the level lacks", () => {
    const near = listByJunction(road, [undefined, at(on(9, 0)), at(on(0, 0))]);
    expect([under(near, 0), under(near, 1)]).toEqual([[2], [2]]);
  });

  it("moves a vehicle to the ends of the segment it came onto", () => {
    const before = [at(on(3, 0)), at(inside(0, STRAIGHT, 0))];
    const near = listByJunction(tee, before);
    relist(tee, near, 1, before[1], at(on(4, 0)));
    expect([0, 2, 3].map((id) => under(near, id))).toEqual([[0, 1], [0], [1]]);
  });

  it("takes a vehicle off the junction it left behind", () => {
    const before = [at(on(3, 0))];
    const near = listByJunction(tee, before);
    relist(tee, near, 0, before[0], at(inside(0, STRAIGHT, 0)));
    expect([0, 2].map((id) => under(near, id))).toEqual([[0], []]);
  });

  it("takes a vehicle that is gone off every list", () => {
    const before = [at(on(3, 0)), at(on(3, metres(20)))];
    const near = listByJunction(tee, before);
    relist(tee, near, 0, before[0], undefined);
    expect([0, 2].map((id) => under(near, id))).toEqual([[1], [1]]);
  });

  it("keeps a vehicle once when it stays between the same junctions", () => {
    const before = [at(on(3, 0))];
    const near = listByJunction(tee, before);
    relist(tee, near, 0, before[0], at(on(3, metres(5))));
    expect([near[0], near[2]]).toEqual([[0], [0]]);
  });
});

describe("the list a place looks in", () => {
  const near = listByJunction(tee, [at(on(3, 0)), at(on(4, 0))]);

  it("is, on a segment, that of the junction ahead", () => {
    expect(listedNear(tee, on(3, 0), near)).toBe(near[0]);
    expect(listedNear(tee, on(4, 0), near)).toBe(near[3]);
  });

  it("is, on a connector, that of its junction", () => {
    expect(listedNear(tee, inside(0, STRAIGHT, 0), near)).toBe(near[0]);
  });

  it("is empty, not a scan of everything, at a junction with no vehicle", () => {
    expect(listedNear(tee, on(1, 0), near)).toEqual([]);
  });

  it("is none for a segment the level lacks", () => {
    expect(listedNear(tee, on(9, 0), near)).toBeNull();
  });
});
