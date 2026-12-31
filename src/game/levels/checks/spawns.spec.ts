import { describe, expect, it } from "vitest";

import type { Level, TrafficSpawn } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";

import { loadLevel } from "../index";
import { validateLevel } from "../schema";
import { broken } from "./testing";

const spawn: TrafficSpawn = {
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

  it("accepts the traffic of the test town", () => {
    expect(validateLevel(loadLevel("test-town"))).toEqual([]);
  });
});
