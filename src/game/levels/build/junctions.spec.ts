import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { seconds } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { crossroads, teeJunction } from "../src/fixtures";
import { buildLevel } from "./build";
import { connectorsFrom, exitsFrom, junctionAhead, withRoad } from "./testing";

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

describe("traffic lights", () => {
  it("puts the arms along the first road in one group and shifts the rest", () => {
    const cross = buildLevel(crossroads({ lights: true }));
    const along = { offset: 0, green: 480, yellow: 180, red: 660 };
    const across = { offset: 660, green: 480, yellow: 180, red: 660 };
    expect(cross.junctions[0]?.lights).toEqual({
      offset: 0,
      phases: [
        { segmentId: SOUTH_IN, ...along },
        { segmentId: WEST_IN, ...across },
        { segmentId: NORTH_IN, ...along },
        { segmentId: EAST_IN, ...across },
      ],
    });
    expect(cross.junctions.slice(1).every((j) => j.lights === null)).toBe(true);
    expect(buildLevel(crossroads()).junctions[0]?.lights).toBeNull();
  });

  it("makes each group's red as long as the other group's green and yellow", () => {
    const source = crossroads({ lights: true });
    const [centre, ...rest] = source.nodes;
    if (!centre) throw new Error("no centre");
    const timed = {
      ...centre,
      lightSeconds: { green: 10, yellow: 3, red: 18 },
    };
    const level = buildLevel({ ...source, nodes: [timed, ...rest] });
    const phases = level.junctions[0]?.lights?.phases ?? [];
    expect(phases[0]).toEqual({
      segmentId: SOUTH_IN,
      offset: 0,
      green: seconds(10),
      yellow: seconds(3),
      red: seconds(18),
    });
    expect(phases[1]).toEqual({
      segmentId: WEST_IN,
      offset: seconds(13),
      green: seconds(15),
      yellow: seconds(3),
      red: seconds(13),
    });
  });

  it("puts an arm 45° or more off the axis in the second group", () => {
    const source = crossroads({ lights: true });
    const level = buildLevel({
      ...source,
      nodes: [
        ...source.nodes,
        { id: "nw", at: [-200, 200], control: "turnaround" },
        { id: "nne", at: [100, 200], control: "turnaround" },
      ],
      roads: [
        ...source.roads,
        { id: "diagonal", from: "c", to: "nw", lanes: [1, 1], limitKmh: 40 },
        { id: "steep", from: "c", to: "nne", lanes: [1, 1], limitKmh: 40 },
      ],
    });
    const offsetOf = (segmentId: number): number | undefined =>
      level.junctions[0]?.lights?.phases.find((p) => p.segmentId === segmentId)
        ?.offset;
    expect(offsetOf(9)).toBe(660);
    expect(offsetOf(11)).toBe(0);
    expect(exitsFrom(level, SOUTH_IN).map((e) => e.turn)).toEqual([
      "uturn",
      "left",
      "left",
      "straight",
      "straight",
      "right",
    ]);
    expect(validateLevel(level)).toEqual([]);
  });
});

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
      const minor = c.from === STEM_IN;
      const majorConflicts = c.conflicts.filter(
        (id) => junction.connectors[id]?.from !== STEM_IN,
      );
      expect(c.yieldTo).toEqual(minor ? majorConflicts : []);
    }
    expect(connector(priority, TEE_EAST_IN, 0, STEM_OUT).yieldTo).toEqual([]);
  });

  it("has nobody give way at an uncontrolled junction", () => {
    const tee = buildLevel(source);
    expect(
      tee.junctions[0]?.connectors.every((c) => c.yieldTo.length === 0),
    ).toBe(true);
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
