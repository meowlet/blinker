import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const segment = (level: Level, id: number) => pick(level.segments, id);

describe("validateLevel segment references", () => {
  const cases: [string, (level: Level) => void, string[]][] = [
    [
      "a segment whose id is not its place",
      (level) => (segment(level, 2).id = 9),
      ["segment 2: its id is 9"],
    ],
    [
      "an opposite segment that does not exist",
      (level) => (segment(level, 2).oppositeId = 40),
      [
        "segment 2: its opposite segment 40 does not exist",
        "segment 3: its opposite segment 2 does not point back",
      ],
    ],
    [
      "an opposite segment that does not point back",
      (level) => (segment(level, 2).oppositeId = 5),
      [
        "segment 2: its opposite segment 5 does not point back",
        "segment 3: its opposite segment 2 does not point back",
      ],
    ],
    [
      "opposite segments of different lengths",
      (level) => {
        segment(level, 2).length += 1000;
      },
      [
        "segment 2: its length differs from its opposite segment 3",
        "segment 3: its length differs from its opposite segment 2",
      ],
    ],
    [
      "a limit past the end",
      (level) => {
        const road = segment(level, 0);
        road.limits.push({ from: road.length + 1, mkmh: 30_000 });
      },
      ["segment 0: a limit lies outside it"],
    ],
    [
      "a reversed solid line",
      (level) => segment(level, 0).solid.push({ from: 9, to: 3, boundary: 1 }),
      ["segment 0: a solid line lies outside it"],
    ],
    [
      "a solid line on a boundary that does not exist",
      (level) => segment(level, 0).solid.push({ from: 3, to: 9, boundary: 2 }),
      ["segment 0: a solid line is on boundary 2"],
    ],
    [
      "a lane end on a lane that does not exist",
      (level) => segment(level, 0).laneEnds.push({ lane: 2, at: 5 }),
      ["segment 0: a lane end is on lane 2"],
    ],
    [
      "a negative lane end",
      (level) => segment(level, 0).laneEnds.push({ lane: 1, at: -5 }),
      ["segment 0: a lane end lies outside it"],
    ],
    [
      "a curve past the end",
      (level) => {
        const road = segment(level, 0);
        road.curves.push({ from: 0, to: road.length + 1, safeMkmh: 30_000 });
      },
      ["segment 0: a curve lies outside it"],
    ],
    [
      "a negative kerb",
      (level) =>
        segment(level, 4).kerb.push({ from: -1, to: 5, noStopping: false }),
      ["segment 4: a kerb lies outside it"],
    ],
  ];

  it.each(cases)("reports %s", (_, change, errors) => {
    expect(validateLevel(broken(change))).toEqual(errors);
  });

  const cascading: [string, (level: Level) => void, string[]][] = [
    [
      "a segment without lanes",
      (level) => (segment(level, 2).lanes = 0),
      ["segment 2: it has no lanes"],
    ],
    [
      "a segment without length",
      (level) => (segment(level, 1).length = 0),
      ["segment 1: it has no length"],
    ],
    [
      "a segment from a junction that does not exist",
      (level) => (segment(level, 2).from = 9),
      ["segment 2: junction 9 does not exist"],
    ],
    [
      "a segment to a junction that does not exist",
      (level) => (segment(level, 2).to = -1),
      ["segment 2: junction -1 does not exist"],
    ],
  ];

  it.each(cascading)("reports %s", (_, change, [error]) => {
    expect(validateLevel(broken(change))).toContain(error);
  });
});
