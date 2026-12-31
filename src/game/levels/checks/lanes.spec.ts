import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { validateLevel } from "../schema";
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
      "a lane that ends three times, once",
      (level) => {
        ends(level, 2).push(
          { lane: 0, at: 1000 },
          { lane: 0, at: 1000 },
          { lane: 0, at: 3000 },
        );
      },
      ["segment 2: lane 0 ends more than once"],
    ],
    [
      "a segment whose lanes all end",
      (level) => {
        ends(level, 1).push({ lane: 0, at: 1000 }, { lane: 1, at: 2000 });
      },
      ["segment 1: every lane ends"],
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
});
