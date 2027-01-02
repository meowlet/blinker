import { describe, expect, it } from "vitest";

import type { Level, TrafficSpawn } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";

import { buildLevel } from "../build/build";
import { withRoad } from "../build/testing";
import { loadLevel } from "../index";
import { roundabout } from "../src/fixtures";
import { validateLevel } from "../schema";
import { broken } from "./testing";

const spawn: TrafficSpawn = {
  kind: "car",
  tick: 60,
  segmentId: 0,
  lane: 0,
  pos: 10 * CAR_LENGTH,
  mkmh: 30_000,
  exits: [],
};

describe("validateLevel traffic", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a vehicle with no speed",
      (level) => level.traffic.push({ ...spawn, mkmh: 0 }),
      ["traffic 0: its speed is not above 0"],
    ],
    [
      "a vehicle with a negative speed",
      (level) => level.traffic.push(spawn, { ...spawn, tick: 90, mkmh: -1 }),
      ["traffic 1: its speed is not above 0"],
    ],
    [
      "two vehicles that appear on top of each other",
      (level) =>
        level.traffic.push(
          spawn,
          { ...spawn, lane: 1 },
          { ...spawn, pos: spawn.pos + CAR_LENGTH - 1 },
        ),
      ["traffic 2: it appears on top of traffic 0"],
    ],
    [
      "two vehicles that appear at the same place",
      (level) => level.traffic.push(spawn, spawn),
      ["traffic 1: it appears on top of traffic 0"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts vehicles that appear bumper to bumper, in two lanes, on two segments or at two moments", () => {
    const level = broken((changed) => {
      changed.traffic.push(
        spawn,
        { ...spawn, pos: spawn.pos + CAR_LENGTH },
        { ...spawn, lane: 1 },
        { ...spawn, segmentId: 1 },
        { ...spawn, tick: 61 },
      );
    });
    expect(validateLevel(level)).toEqual([]);
  });

  it("reports a vehicle that appears in a lane that ends ahead of it", () => {
    const level = broken((changed) => {
      changed.segments[0]?.laneEnds.push({ lane: 1, at: 20 * CAR_LENGTH });
      changed.traffic.push({ ...spawn, lane: 1 }, { ...spawn, tick: 90 });
      changed.traffic.push({
        ...spawn,
        tick: 120,
        lane: 1,
        pos: 30 * CAR_LENGTH,
      });
    });
    expect(validateLevel(level)).toEqual([
      "traffic 0: lane 1 of segment 0 ends on its way",
    ]);
  });

  it("reports a vehicle whose route leads into a lane that ends", () => {
    const level = broken((changed) => {
      changed.segments[4]?.laneEnds.push({ lane: 0, at: 20 * CAR_LENGTH });
      changed.traffic.push(
        { ...spawn, exits: [2] },
        { ...spawn, tick: 90, exits: [1] },
      );
    });
    expect(validateLevel(level)).toEqual([
      "traffic 0: lane 0 of segment 4 ends on its way",
    ]);
  });

  it("reports a route that takes an exit its lane has no connector for", () => {
    const ring = structuredClone(
      buildLevel(withRoad(roundabout(), "east", { lanes: [1, 1] })),
    );
    ring.traffic.push(
      { ...spawn, lane: 1, exits: [0, 1] },
      { ...spawn, tick: 90, lane: 0, exits: [0, 1] },
    );
    expect(validateLevel(ring)).toEqual([
      "traffic 1: lane 0 of segment 8 has no connector for exit 1",
    ]);
  });

  it("accepts the traffic of the test town", () => {
    expect(validateLevel(loadLevel("test-town"))).toEqual([]);
  });
});
