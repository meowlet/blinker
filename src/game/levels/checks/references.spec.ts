import { describe, expect, it } from "vitest";

import type { Level, Segment } from "@/game/sim/level";

import { levelSchema, validateLevel } from "../schema";
import { broken, pick } from "./testing";

const segment = (level: Level, id: number) => pick(level.segments, id);
const centre = (level: Level) => pick(level.junctions, 0);
const connector = (level: Level, id: number) =>
  pick(centre(level).connectors, id);
const spawn = {
  kind: "car" as const,
  tick: 0,
  segmentId: 0,
  lane: 0,
  pos: 0,
  mkmh: 30_000,
  exits: [],
};
const crossing = {
  segmentId: 0,
  period: 1200,
  offset: 0,
  wait: 180,
  cross: 360,
};

describe("validateLevel references", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a junction whose id is not its place",
      (level) => (pick(level.junctions, 3).id = 7),
      ["junction 3: its id is 7"],
    ],
    [
      "a connector whose id is not its place",
      (level) => (connector(level, 31).id = 40),
      ["junction 0 connector 31: its id is 40"],
    ],
    [
      "a connector from a segment that does not exist",
      (level) => (connector(level, 2).from = 40),
      ["junction 0 connector 2: segment 40 does not exist"],
    ],
    [
      "a connector from a segment that ends elsewhere",
      (level) => (connector(level, 2).from = 1),
      ["junction 0 connector 2: segment 1 does not end at this junction"],
    ],
    [
      "a connector to a segment that starts elsewhere",
      (level) => (connector(level, 2).to = 0),
      ["junction 0 connector 2: segment 0 does not start at this junction"],
    ],
    [
      "a connector from a lane that does not exist",
      (level) => (connector(level, 2).fromLane = 2),
      ["junction 0 connector 2: segment 0 has no lane 2"],
    ],
    [
      "a connector to a lane that does not exist",
      (level) => (connector(level, 2).toLane = -1),
      ["junction 0 connector 2: segment 4 has no lane -1"],
    ],
    [
      "a conflict with a connector that does not exist",
      (level) => connector(level, 2).conflicts.push(32),
      ["junction 0 connector 2: connector 32 does not exist"],
    ],
    [
      "giving way to a connector that does not exist",
      (level) => connector(level, 2).yieldTo.push(-1),
      ["junction 0 connector 2: connector -1 does not exist"],
    ],
    [
      "exits from a segment that does not exist",
      (level) => (pick(centre(level).exits, 0).from = 40),
      ["junction 0: its exits name segment 40, which does not exist"],
    ],
    [
      "an exit to a segment that does not exist",
      (level) => pick(centre(level).exits, 0).to.push(40),
      ["junction 0: its exits name segment 40, which does not exist"],
    ],
    [
      "a default exit that is not in the list",
      (level) => (pick(centre(level).exits, 0).straight = 4),
      ["junction 0: the default exit of segment 0 is not one of its exits"],
    ],
    [
      "a light phase for a segment that does not exist",
      (level) => {
        const phase = centre(level).lights?.phases[0];
        if (phase) phase.segmentId = 40;
      },
      ["junction 0: a light phase names segment 40, which does not exist"],
    ],
    [
      "a crossing on a segment that does not exist",
      (level) =>
        level.crossings.push({ ...crossing, segmentId: 8, from: 0, to: 9 }),
      ["crossing 0: segment 8 does not exist"],
    ],
    [
      "a reversed crossing",
      (level) => level.crossings.push({ ...crossing, from: 9, to: 0 }),
      ["crossing 0: it lies outside segment 0"],
    ],
    [
      "a start on a segment that does not exist",
      (level) => (level.start.segmentId = 8),
      ["start: segment 8 does not exist"],
    ],
    [
      "a negative start",
      (level) => (level.start.pos = -1),
      ["start: it lies outside segment 0"],
    ],
    [
      "a goal on a segment that does not exist",
      (level) => (level.goal.segmentId = -1),
      ["goal: segment -1 does not exist"],
    ],
    [
      "a goal past the end",
      (level) => (level.goal.to = segment(level, 4).length + 1),
      ["goal: it lies outside segment 4"],
    ],
    [
      "a guide through a segment that does not exist",
      (level) => level.guide.push(8),
      ["guide: segment 8 does not exist"],
    ],
    [
      "traffic on a segment that does not exist",
      (level) => level.traffic.push({ ...spawn, segmentId: 8 }),
      ["traffic 0: segment 8 does not exist"],
    ],
    [
      "traffic on a lane that does not exist",
      (level) => level.traffic.push({ ...spawn, lane: 2 }),
      ["traffic 0: segment 0 has no lane 2"],
    ],
    [
      "traffic past the end",
      (level) =>
        level.traffic.push({ ...spawn, pos: segment(level, 0).length + 1 }),
      ["traffic 0: it lies outside segment 0"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("rejects a key the level format does not have", () => {
    const level = broken(() => {});
    expect(levelSchema.safeParse(level).success).toBe(true);
    expect(levelSchema.safeParse({ ...level, extra: 1 }).success).toBe(false);
    const [first, ...rest] = level.segments;
    const segments = [{ ...first, colour: "red" }, ...rest];
    expect(levelSchema.safeParse({ ...level, segments }).success).toBe(false);
    const flat: Partial<Segment> = { ...first };
    delete flat.ring;
    expect(
      levelSchema.safeParse({ ...level, segments: [flat, ...rest] }).success,
    ).toBe(false);
  });
});
