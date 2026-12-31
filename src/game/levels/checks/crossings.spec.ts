import { describe, expect, it } from "vitest";

import type { Crossing, Level } from "@/game/sim/level";
import { metres } from "@/game/sim/units";

import { loadLevel } from "../index";
import { validateLevel } from "../schema";
import { broken } from "./testing";

const crossing: Crossing = {
  segmentId: 0,
  from: metres(100),
  to: metres(104),
  period: 1200,
  offset: 0,
  wait: 180,
  cross: 360,
};

describe("validateLevel crossings", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a crossing with no period",
      (level) => level.crossings.push({ ...crossing, period: 0 }),
      ["crossing 0: its period is not above 0"],
    ],
    [
      "a crossing with a negative period",
      (level) => level.crossings.push({ ...crossing, period: -1200 }),
      ["crossing 0: its period is not above 0"],
    ],
    [
      "a crossing where nobody waits",
      (level) => level.crossings.push({ ...crossing, wait: 0 }),
      [
        "crossing 0: its wait is not above 0",
        "crossing 0: its wait is too short for a vehicle at the limit to reach it",
      ],
    ],
    [
      "a crossing where nobody walks",
      (level) => level.crossings.push({ ...crossing, cross: 0 }),
      ["crossing 0: its walk is not above 0"],
    ],
    [
      "a crossing that is never clear",
      (level) => level.crossings.push({ ...crossing, period: 540 }),
      ["crossing 0: it is never clear"],
    ],
    [
      "a crossing with no width",
      (level) => level.crossings.push({ ...crossing, to: crossing.from }),
      ["crossing 0: it has no width"],
    ],
    [
      "a wait that ends before a vehicle at the limit has reached the crossing",
      (level) => level.crossings.push({ ...crossing, wait: 149 }),
      [
        "crossing 0: its wait is too short for a vehicle at the limit to reach it",
      ],
    ],
    [
      "two crossings that overlap on one segment",
      (level) =>
        level.crossings.push(
          crossing,
          { ...crossing, segmentId: 1 },
          { ...crossing, from: metres(104), to: metres(108) },
          { ...crossing, from: metres(103), to: metres(107) },
        ),
      [
        "crossing 3: it overlaps crossing 0",
        "crossing 3: it overlaps crossing 2",
      ],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts the shortest wait that lets a vehicle at the limit reach the crossing", () => {
    const level = broken((made) =>
      made.crossings.push({ ...crossing, wait: 150 }),
    );
    expect(validateLevel(level)).toEqual([]);
  });

  it("accepts an offset outside the period, which wraps", () => {
    const level = broken((made) =>
      made.crossings.push(
        { ...crossing, offset: -50 },
        { ...crossing, segmentId: 1, offset: 5000 },
      ),
    );
    expect(validateLevel(level)).toEqual([]);
  });

  it("accepts the crossings of the test town", () => {
    const town = loadLevel("test-town");
    expect(town.crossings).toHaveLength(2);
    expect(validateLevel(town)).toEqual([]);
  });
});
