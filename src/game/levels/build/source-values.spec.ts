import { describe, expect, it } from "vitest";

import { straightRoad } from "../src/fixtures";
import { buildLevel } from "./build";
import type { LevelSource, RoadSource } from "./source";
import { withRoad } from "./testing";

const plain = straightRoad();
const road = (change: Partial<RoadSource>): LevelSource =>
  withRoad(plain, "main", change);
const crossing = {
  road: "main",
  atM: 180,
  widthM: 4,
  periodS: 20,
  offsetS: 0,
  waitS: 3,
  crossS: 6,
};
const crossed = (change: Partial<typeof crossing>): LevelSource => ({
  ...plain,
  crossings: [{ ...crossing, ...change }],
});

describe("a source with bad values", () => {
  const centre = /road main: a solid centre range starts off the road/;
  const cases: [string, LevelSource, RegExp][] = [
    [
      "a fractional lane count",
      road({ lanes: [1.5, 1] }),
      /road main: its lane counts/,
    ],
    [
      "a negative lane count",
      road({ lanes: [-1, 2] }),
      /road main: its lane counts/,
    ],
    [
      "a crossing with a negative period",
      crossed({ periodS: -20 }),
      /crossing 0: its period is not above 0/,
    ],
    [
      "a crossing with a negative wait",
      crossed({ waitS: -1 }),
      /crossing 0: its wait is not above 0/,
    ],
    [
      "a crossing where nobody waits",
      crossed({ waitS: 0 }),
      /crossing 0: its wait is not above 0/,
    ],
    [
      "a crossing where nobody walks",
      crossed({ crossS: 0 }),
      /crossing 0: its walk is not above 0/,
    ],
    [
      "a crossing that waits and walks longer than its period",
      crossed({ waitS: 10, crossS: 11 }),
      /crossing 0: it is never clear/,
    ],
    [
      "a crossing that fills its period",
      crossed({ waitS: 14, crossS: 6 }),
      /crossing 0: it is never clear/,
    ],
    [
      "a crossing wider than 12 m",
      crossed({ widthM: 12.5 }),
      /crossing 0: it is wider than 12 m/,
    ],
    [
      "a crossing too near the start of the road to stop for",
      crossed({ atM: 30 }),
      /crossing 0: it is nearer the start of its segment than a vehicle needs to stop/,
    ],
    [
      "a crossing too near the end of the road in the other direction",
      crossed({ atM: 940 }),
      /crossing 1: it is nearer the start of its segment than a vehicle needs to stop/,
    ],
    [
      "a solid centre line from before the start",
      road({ centreSolidM: [[-5, 100]] }),
      centre,
    ],
    [
      "a solid centre line from past the end",
      road({ centreSolidM: [[977, 2000]] }),
      centre,
    ],
  ];

  it.each(cases)("throws on %s", (_, source, message) => {
    expect(() => buildLevel(source)).toThrow(message);
  });

  it("accepts a crossing with an offset in the past and a solid centre line from the last metre", () => {
    expect(() => buildLevel(crossed({ offsetS: -1 }))).not.toThrow();
    expect(() => buildLevel(crossed({ widthM: 12 }))).not.toThrow();
    expect(() =>
      buildLevel(road({ centreSolidM: [[976, 2000]] })),
    ).not.toThrow();
  });
});
