import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { crossroads, teeJunction } from "../src/fixtures";
import { buildLevel } from "./build";
import { connectorsFrom, junctionAhead, withRoad } from "./testing";

function connector(level: Level, from: number, lane: number, to: number) {
  const found = connectorsFrom(level, from, lane).find((c) => c.to === to);
  if (!found) throw new Error(`no connector ${from}/${lane} → ${to}`);
  return found;
}

const SOUTH_IN = 0;
const SOUTH_OUT = 1;
const WEST_OUT = 2;
const WEST_IN = 3;
const NORTH_OUT = 4;
const NORTH_IN = 5;
const EAST_OUT = 6;
const EAST_IN = 7;

describe("giving way and conflicts", () => {
  const source = teeJunction();
  const [centre, ...ends] = source.nodes;
  if (!centre) throw new Error("no centre");
  const priority = buildLevel({
    ...source,
    nodes: [
      { ...centre, control: "priority", priorityRoad: ["west", "east"] },
      ...ends,
    ],
  });
  const [
    STEM_IN,
    STEM_OUT,
    TEE_WEST_OUT,
    TEE_WEST_IN,
    TEE_EAST_OUT,
    TEE_EAST_IN,
  ] = [0, 1, 2, 3, 4, 5];

  it("makes the minor road give way to conflicting connectors of the priority road", () => {
    const left = connector(priority, STEM_IN, 0, TEE_WEST_OUT);
    const fromEast = connector(priority, TEE_EAST_IN, 0, TEE_WEST_OUT);
    const fromWest = connector(priority, TEE_WEST_IN, 0, TEE_EAST_OUT);
    expect(left.yieldTo).toContain(fromEast.id);
    expect(left.yieldTo).toContain(fromWest.id);
    const right = connector(priority, STEM_IN, 0, TEE_EAST_OUT);
    expect(right.yieldTo).toContain(fromWest.id);
    expect(right.yieldTo).not.toContain(fromEast.id);
    const junction = junctionAhead(priority, STEM_IN);
    for (const c of junction.connectors) {
      if (c.from !== STEM_IN) continue;
      const majorConflicts = c.conflicts.filter(
        (id) => junction.connectors[id]?.from !== STEM_IN,
      );
      expect(c.yieldTo).toEqual(majorConflicts);
    }
  });

  it("makes a left turn or a U-turn give way to conflicting traffic that goes straight on or right from another arm", () => {
    for (const level of [buildLevel(crossroads()), buildLevel(source)]) {
      const junction = junctionAhead(level, 0);
      for (const c of junction.connectors) {
        const ahead = c.conflicts.filter((id) => {
          const other = junction.connectors[id];
          return (
            other !== undefined &&
            other.from !== c.from &&
            (other.turn === "straight" || other.turn === "right")
          );
        });
        const across = c.turn === "left" || c.turn === "uturn";
        expect(c.yieldTo).toEqual(across ? ahead : []);
      }
    }
    const cross = buildLevel(crossroads({ lights: true }));
    const left = connector(cross, SOUTH_IN, 0, WEST_OUT);
    const oncoming = connector(cross, NORTH_IN, 0, SOUTH_OUT);
    expect(left.yieldTo).toContain(oncoming.id);
    expect(oncoming.yieldTo).toEqual([]);
  });

  it("does not make the priority road give way to the minor road, whatever the turn", () => {
    const junction = junctionAhead(priority, STEM_IN);
    const left = connector(priority, TEE_EAST_IN, 0, STEM_OUT);
    const straight = connector(priority, TEE_WEST_IN, 0, TEE_EAST_OUT);
    expect(left.turn).toBe("left");
    const oncomingRight = connector(priority, TEE_WEST_IN, 0, STEM_OUT);
    expect(left.yieldTo).toEqual([straight.id, oncomingRight.id]);
    for (const c of junction.connectors) {
      if (c.from === STEM_IN) continue;
      for (const id of c.yieldTo)
        expect(junction.connectors[id]?.from).not.toBe(STEM_IN);
    }
  });

  it("marks connectors that cross or end in the same lane as conflicting", () => {
    const cross = buildLevel(crossroads());
    const junction = junctionAhead(cross, SOUTH_IN);
    const straight = connector(cross, SOUTH_IN, 0, NORTH_OUT);
    const crossing = connector(cross, WEST_IN, 0, EAST_OUT);
    const oncoming = connector(cross, NORTH_IN, 0, SOUTH_OUT);
    const oncomingLeft = connector(cross, NORTH_IN, 0, EAST_OUT);
    const sameTarget = connector(cross, EAST_IN, 0, NORTH_OUT);
    const sameLane = connector(cross, SOUTH_IN, 0, WEST_OUT);
    const nextLane = connector(cross, SOUTH_IN, 1, NORTH_OUT);
    expect(straight.conflicts).toContain(crossing.id);
    expect(straight.conflicts).toContain(oncomingLeft.id);
    expect(straight.conflicts).toContain(sameTarget.id);
    expect(straight.conflicts).not.toContain(oncoming.id);
    expect(straight.conflicts).not.toContain(sameLane.id);
    expect(straight.conflicts).not.toContain(nextLane.id);
    for (const c of junction.connectors) {
      expect(c.conflicts).not.toContain(c.id);
      expect(c.conflicts).toEqual(c.conflicts.toSorted((a, b) => a - b));
      for (const other of c.conflicts)
        expect(junction.connectors[other]?.conflicts).toContain(c.id);
    }
    expect(junction.connectors.map((c) => c.id)).toEqual(
      junction.connectors.map((_, index) => index),
    );
  });

  it("marks connectors that pass within 2 m of each other as conflicting", () => {
    const cross = buildLevel(crossroads());
    const leftFromSouth = connector(cross, SOUTH_IN, 0, WEST_OUT);
    const leftFromNorth = connector(cross, NORTH_IN, 1, EAST_OUT);
    expect(leftFromSouth.conflicts).toContain(leftFromNorth.id);
    expect(leftFromNorth.conflicts).toContain(leftFromSouth.id);
    const uturn = connector(cross, SOUTH_IN, 1, SOUTH_OUT);
    const crossing = connector(cross, WEST_IN, 1, EAST_OUT);
    expect(uturn.conflicts).toContain(crossing.id);
    expect(crossing.conflicts).toContain(uturn.id);
  });

  it("marks a connector legal only when the lane arrows allow its turn", () => {
    const arrows = withRoad(crossroads(), "south", {
      laneArrows: {
        forward: [
          ["uturn", "left"],
          ["straight", "right"],
        ],
      },
    });
    const level = buildLevel(arrows);
    expect(connectorsFrom(level, SOUTH_IN, 0).map((c) => c.legal)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(connectorsFrom(level, SOUTH_IN, 1).map((c) => c.legal)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(connectorsFrom(level, WEST_IN).every((c) => c.legal)).toBe(true);
  });

  it("keeps a left turn by the centre and a right turn by the kerb", () => {
    const cross = buildLevel(crossroads());
    expect(
      connectorsFrom(cross, SOUTH_IN).map((c) => [c.fromLane, c.toLane]),
    ).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 1],
    ]);
    const narrow = buildLevel(
      withRoad(crossroads(), "east", { lanes: [1, 1] }),
    );
    expect(connector(narrow, SOUTH_IN, 1, EAST_OUT).toLane).toBe(0);
    expect(connector(narrow, SOUTH_IN, 0, EAST_OUT).toLane).toBe(0);
    const wide = buildLevel(withRoad(crossroads(), "south", { lanes: [1, 1] }));
    expect(connector(wide, SOUTH_IN, 0, EAST_OUT).toLane).toBe(1);
    expect(connector(wide, SOUTH_IN, 0, WEST_OUT).toLane).toBe(0);
  });
});
