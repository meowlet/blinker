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
  const times = /road main: a crossing has bad times/;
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
    ["a crossing with a negative period", crossed({ periodS: -20 }), times],
    ["a crossing with a negative wait", crossed({ waitS: -1 }), times],
    ["a crossing with a negative walk", crossed({ crossS: -1 }), times],
    ["a crossing with a negative offset", crossed({ offsetS: -1 }), times],
    [
      "a crossing that waits and walks longer than its period",
      crossed({ waitS: 10, crossS: 11 }),
      times,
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

  it("accepts a crossing that fills its period and a solid centre line from the last metre", () => {
    expect(() => buildLevel(crossed({ waitS: 14, crossS: 6 }))).not.toThrow();
    expect(() =>
      buildLevel(road({ centreSolidM: [[976, 2000]] })),
    ).not.toThrow();
  });
});
