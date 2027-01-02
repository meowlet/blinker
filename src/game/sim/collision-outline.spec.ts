import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { connectorUnder, overlapping, type Body } from "./collision";
import { connectorOf, junctionOf } from "./level";
import { CAR_LENGTH } from "./tuning";
import { metres } from "./units";

const cross = buildLevel(crossroads());
const centre = junctionOf(cross, 0);
const NORTHWARD = 2;
const WESTWARD = 10;
const NORTH_OUT = 4;
const STEP = metres(0.05);

function on(id: number, pos: number): Body {
  return { place: { kind: "connector", junctionId: 0, id, pos }, speed: 0 };
}

function hitRange(otherM: number): [number, number] | null {
  const other = on(WESTWARD, metres(otherM));
  const hits: number[] = [];
  const { length } = connectorOf(centre, NORTHWARD);
  for (let n = 0; n * STEP <= length; n++)
    if (overlapping(cross, on(NORTHWARD, n * STEP), other)) hits.push(n);
  const [first] = hits;
  const last = hits.at(-1);
  return first === undefined || last === undefined ? null : [first, last];
}

describe("the outline of two cars whose paths cross at a right angle", () => {
  it("is clear while the other car has not reached the path or has left it", () => {
    expect(hitRange(12)).toBeNull();
    expect(hitRange(20)).toBeNull();
  });

  it("is hit over the same stretch, counted in steps of 5 cm, for a nose that has just arrived and a tail that is about to leave", () => {
    expect(hitRange(13)).toEqual([204, 296]);
    expect(hitRange(19)).toEqual([204, 296]);
  });

  it("is hit over a longer stretch when the other car lies across the path", () => {
    expect(hitRange(14)).toEqual([187, 313]);
    expect(hitRange(16)).toEqual([184, 316]);
    expect(hitRange(18)).toEqual([187, 313]);
  });
});

describe("the outline of a car that turns left across one that comes straight on", () => {
  const LEFT = 1;
  const ONCOMING = 18;
  const CM = metres(1) / 100;
  const other = on(ONCOMING, metres(15));

  it("is sampled at four points along the body: the last centimetre that still hits", () => {
    expect(overlapping(cross, on(LEFT, 1735 * CM), other)).toBe(true);
    expect(overlapping(cross, on(LEFT, 1736 * CM), other)).toBe(false);
    expect(overlapping(cross, on(LEFT, 994 * CM), other)).toBe(true);
    expect(overlapping(cross, on(LEFT, 993 * CM), other)).toBe(false);
  });
});

describe("the connector a vehicle on the next road still stands on", () => {
  const out = (pos: number, via: number | null): Body => ({
    place: { kind: "segment", id: NORTH_OUT, lane: 0, pos },
    speed: 0,
    via,
  });

  it("is the one it came through until its whole length is out", () => {
    const through = connectorOf(centre, NORTHWARD);
    expect(through.to).toBe(NORTH_OUT);
    expect(connectorUnder(cross, centre, out(0, NORTHWARD))).toBe(through);
    expect(connectorUnder(cross, centre, out(CAR_LENGTH - 1, NORTHWARD))).toBe(
      through,
    );
    expect(
      connectorUnder(cross, centre, out(CAR_LENGTH, NORTHWARD)),
    ).toBeUndefined();
    expect(connectorUnder(cross, centre, out(0, null))).toBeUndefined();
  });

  it("is none when the connector it remembers does not lead to its road", () => {
    expect(connectorOf(centre, WESTWARD).to).not.toBe(NORTH_OUT);
    expect(connectorUnder(cross, centre, out(0, WESTWARD))).toBeUndefined();
  });

  it("is none in a junction the road does not come from", () => {
    const end = junctionOf(cross, 3);
    expect(cross.segments[NORTH_OUT]?.to).toBe(end.id);
    expect(connectorUnder(cross, end, out(0, 0))).toBeUndefined();
  });
});
