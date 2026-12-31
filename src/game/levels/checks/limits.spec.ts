import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const limits = (level: Level, id: number) => pick(level.segments, id).limits;

describe("validateLevel speed limits", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a segment without a limit",
      (level) => {
        limits(level, 2).length = 0;
      },
      ["segment 2: it has no speed limit"],
    ],
    [
      "a first limit that starts after the start of the segment",
      (level) => {
        pick(limits(level, 0), 0).from = 100;
      },
      ["segment 0: its first limit does not start at 0"],
    ],
    [
      "limits that are not in ascending order",
      (level) => {
        limits(level, 1).push(
          { from: 2000, mkmh: 40_000 },
          { from: 1000, mkmh: 30_000 },
        );
      },
      ["segment 1: its limits are not in ascending order"],
    ],
    [
      "two limits that start at the same place",
      (level) => {
        limits(level, 1).push(
          { from: 1000, mkmh: 40_000 },
          { from: 1000, mkmh: 30_000 },
        );
      },
      ["segment 1: its limits are not in ascending order"],
    ],
    [
      "a negative limit",
      (level) => {
        pick(limits(level, 3), 0).mkmh = -5;
      },
      ["segment 3: a limit is not above 0"],
    ],
    [
      "a limit of 0",
      (level) => {
        limits(level, 3).push({ from: 1000, mkmh: 0 });
      },
      ["segment 3: a limit is not above 0"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts a segment with several ascending limits", () => {
    const level = broken((changed) => {
      limits(changed, 0).push(
        { from: 1000, mkmh: 40_000 },
        { from: 2000, mkmh: 60_000 },
      );
    });
    expect(validateLevel(level)).toEqual([]);
  });
});
