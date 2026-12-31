import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { validateLevel } from "../schema";
import { laneErrors } from "./lanes";
import { broken, pick } from "./testing";

const ends = (level: Level, id: number) => pick(level.segments, id).laneEnds;

describe("validateLevel lane ends", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a lane that ends twice",
      (level) => {
        ends(level, 0).push({ lane: 1, at: 2000 }, { lane: 1, at: 1000 });
      },
      ["segment 0: lane 1 ends more than once"],
    ],
    [
      "a segment whose lanes all end",
      (level) => {
        ends(level, 1).push({ lane: 0, at: 1000 }, { lane: 1, at: 2000 });
      },
      ["segment 1: lane 1 ends with no lane beside it to move to"],
    ],
    [
      "two lanes that end at the same place",
      (level) => {
        ends(level, 1).push({ lane: 0, at: 1000 }, { lane: 1, at: 1000 });
      },
      [
        "segment 1: lane 0 ends with no lane beside it to move to",
        "segment 1: lane 1 ends with no lane beside it to move to",
      ],
    ],
    [
      "a lane that ends where the segment ends",
      (level) => {
        const segment = pick(level.segments, 2);
        segment.laneEnds.push({ lane: 1, at: segment.length });
      },
      ["segment 2: lane 1 ends where the segment ends"],
    ],
    [
      "a lane that ends where it starts",
      (level) => {
        ends(level, 3).push({ lane: 1, at: 0 });
      },
      ["segment 3: lane 1 ends where it starts"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts a segment with one lane that ends once", () => {
    const level = broken((changed) => {
      ends(changed, 0).push({ lane: 1, at: 1000 });
    });
    expect(validateLevel(level)).toEqual([]);
  });

  const threeLanes = (laneEnds: { lane: number; at: number }[]): Level =>
    broken((level) => {
      Object.assign(pick(level.segments, 0), { lanes: 3, laneEnds });
    });

  it("reports a lane whose only neighbour ends first", () => {
    const level = threeLanes([
      { lane: 2, at: 100 },
      { lane: 1, at: 50 },
    ]);
    expect(laneErrors(level)).toEqual([
      "segment 0: lane 2 ends with no lane beside it to move to",
    ]);
  });

  it("reports the only lane of a segment when it ends", () => {
    const level = broken((changed) => {
      Object.assign(pick(changed.segments, 0), {
        lanes: 1,
        laneEnds: [{ lane: 0, at: 100 }],
      });
    });
    expect(laneErrors(level)).toEqual([
      "segment 0: lane 0 ends with no lane beside it to move to",
    ]);
  });

  it("accepts lanes that end one after the other from the outside in", () => {
    const level = threeLanes([
      { lane: 2, at: 50 },
      { lane: 1, at: 100 },
    ]);
    expect(laneErrors(level)).toEqual([]);
  });
});
