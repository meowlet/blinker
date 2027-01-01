import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { metres } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const curves = (level: Level, id: number) => pick(level.segments, id).curves;
const AFTER = metres(60);

describe("validateLevel curves", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "two curves that overlap",
      (level) => {
        curves(level, 0).push(
          { from: 1000, to: 3000, safeMkmh: 50_000 },
          { from: 2999, to: 5000, safeMkmh: 50_000 },
        );
      },
      ["segment 0: its curves overlap or are not in ascending order"],
    ],
    [
      "curves that are not in ascending order",
      (level) => {
        curves(level, 1).push(
          { from: 4000, to: 5000, safeMkmh: 50_000 },
          { from: 1000, to: 2000, safeMkmh: 50_000 },
        );
      },
      ["segment 1: its curves overlap or are not in ascending order"],
    ],
    [
      "a curve with no safe speed",
      (level) => {
        curves(level, 2).push({ from: 1000, to: 2000, safeMkmh: 0 });
      },
      [
        "segment 2: a curve has a safe speed below the speed limit shown there",
        "segment 2: a curve has a safe speed that is not above 0",
      ],
    ],
    [
      "a curve with a safe speed below the limit of its road",
      (level) => {
        curves(level, 0).push({ from: 1000, to: 2000, safeMkmh: 49_999 });
      },
      ["segment 0: a curve has a safe speed below the speed limit shown there"],
    ],
    [
      "a curve that reaches into a faster part of its road",
      (level) => {
        const road = pick(level.segments, 0);
        road.limits = [
          { from: 0, mkmh: 30_000 },
          { from: 3000, mkmh: 50_000 },
        ];
        road.curves.push({ from: 1000, to: 3000, safeMkmh: 30_000 });
      },
      ["segment 0: a curve has a safe speed below the speed limit shown there"],
    ],
    [
      "a curve that starts in a slow part and ends in a faster one",
      (level) => {
        const road = pick(level.segments, 0);
        road.limits = [
          { from: 0, mkmh: 30_000 },
          { from: 2000, mkmh: 50_000 },
        ];
        road.curves.push({ from: 1000, to: 3000, safeMkmh: 30_000 });
      },
      ["segment 0: a curve has a safe speed below the speed limit shown there"],
    ],
    [
      "a connector with no safe speed",
      (level) => {
        pick(pick(level.junctions, 0).connectors, 3).safeMkmh = 0;
      },
      ["junction 0 connector 3: its safe speed is not above 0"],
    ],
  ];

  it.each(cases)("rejects %s", (_name, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  it("accepts curves that follow each other, even when they touch", () => {
    const level = broken((made) => {
      curves(made, 0).push(
        { from: 1000, to: 3000, safeMkmh: 50_000 },
        { from: 3000, to: 5000, safeMkmh: 60_000 },
        { from: 6000, to: 7000, safeMkmh: 50_000 },
      );
    });
    expect(validateLevel(level)).toEqual([]);
  });

  it("accepts a curve as fast as the limit of the slow part of the road it lies in", () => {
    const level = broken((made) => {
      const road = pick(made.segments, 0);
      road.limits = [
        { from: 0, mkmh: 50_000 },
        { from: 1000, mkmh: 30_000 },
        { from: AFTER + 2001, mkmh: 50_000 },
      ];
      road.curves.push({ from: AFTER, to: AFTER + 2000, safeMkmh: 30_000 });
    });
    expect(validateLevel(level)).toEqual([]);
  });
});
