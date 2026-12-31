import { describe, expect, it } from "vitest";

import type { Crossing, Level } from "@/game/sim/level";
import { stopDistance } from "@/game/sim/speed";
import {
  CAR_LENGTH,
  CROSSING_REACTION_TICKS,
  FOLLOW_GAP,
  SPEEDING_MARGIN,
} from "@/game/sim/tuning";
import { metres } from "@/game/sim/units";

import { buildLevel } from "../build/build";
import { roundabout } from "../src/fixtures";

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

const LENGTH = broken(() => {}).segments[0]?.length ?? 0;
const TOP = 50_000 + SPEEDING_MARGIN;
const REACH = stopDistance(TOP, 1000) + TOP * CROSSING_REACTION_TICKS;
const ROOM = LENGTH - CAR_LENGTH - FOLLOW_GAP;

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

  const placed: [string, Partial<Crossing>, string][] = [
    [
      "a crossing nearer the start than a vehicle at the limit needs to stop",
      { from: REACH - 1, to: REACH - 1 + metres(4) },
      "crossing 0: it is nearer the start of its segment than a vehicle needs to stop",
    ],
    [
      "a crossing that leaves no room for a vehicle before the stop line",
      { from: ROOM + 1 - metres(4), to: ROOM + 1 },
      "crossing 0: it leaves no room for a vehicle before the end of its segment",
    ],
    [
      "a crossing wider than 12 m",
      { from: metres(100), to: metres(112) + 1 },
      "crossing 0: it is wider than 12 m",
    ],
  ];

  it.each(placed)("reports %s", (_, change, error) => {
    const level = broken((made) =>
      made.crossings.push({ ...crossing, segmentId: 1, ...change }),
    );
    expect(validateLevel(level)).toEqual([error]);
  });

  it("accepts a crossing exactly at those bounds", () => {
    const level = broken((made) =>
      made.crossings.push(
        { ...crossing, segmentId: 1, from: REACH, to: REACH + metres(12) },
        { ...crossing, segmentId: 1, from: ROOM - metres(4), to: ROOM },
      ),
    );
    expect(validateLevel(level)).toEqual([]);
  });

  it("reports a crossing on the ring of a roundabout", () => {
    const ring = buildLevel(roundabout());
    const segment = ring.segments.find((candidate) => candidate.ring);
    if (!segment) throw new Error("the roundabout has no ring");
    const level = {
      ...ring,
      crossings: [
        { ...crossing, segmentId: segment.id, from: 0, to: metres(2) },
      ],
    };
    expect(validateLevel(level)).toContain("crossing 0: it is on a roundabout");
  });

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
