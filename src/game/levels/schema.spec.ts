import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { buildLevel } from "./build/build";
import type { LevelSource } from "./build/source";
import { broken } from "./checks/testing";
import { levelSchema, validateLevel } from "./schema";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "./src/fixtures";

describe("levelSchema", () => {
  const level = buildLevel(straightRoad());
  const accepts = (change: Partial<Level>): boolean =>
    levelSchema.safeParse({ ...level, ...change }).success;

  it("keeps grip between 100 and 1000", () => {
    expect(accepts({ grip: 100 })).toBe(true);
    expect(accepts({ grip: 1000 })).toBe(true);
    expect(accepts({ grip: 99 })).toBe(false);
    expect(accepts({ grip: 0 })).toBe(false);
    expect(accepts({ grip: -700 })).toBe(false);
    expect(accepts({ grip: 1001 })).toBe(false);
  });

  it("needs a par above zero", () => {
    expect(accepts({ parTicks: 1 })).toBe(true);
    expect(accepts({ parTicks: 0 })).toBe(false);
    expect(accepts({ parTicks: -60 })).toBe(false);
  });
});

describe("validateLevel", () => {
  it("accepts every fixture", () => {
    for (const source of [crossroads, teeJunction, roundabout, straightRoad]) {
      const level = buildLevel(source());
      expect(validateLevel(level)).toEqual([]);
      expect(levelSchema.parse(level)).toEqual(level);
    }
  });

  it("reports a length that is more than 0.5 m off the shape", () => {
    const stretch = (level: Level, by: number): void => {
      for (const segment of level.segments.slice(0, 2)) segment.length += by;
    };
    expect(validateLevel(broken((level) => stretch(level, 216_000)))).toEqual([
      "segment 0: length is more than 0.5 m off its shape",
      "segment 1: length is more than 0.5 m off its shape",
    ]);
    const connector = broken((level) => {
      const first = level.junctions[0]?.connectors[2];
      if (first) first.length -= 216_000;
    });
    expect(validateLevel(connector)).toEqual([
      "junction 0 connector 2: length is more than 0.5 m off its shape",
    ]);
    expect(validateLevel(broken((level) => stretch(level, 100_000)))).toEqual(
      [],
    );
  });

  it("reports a lane and exit without a connector outside a roundabout", () => {
    const level = broken((draft) => {
      const junction = draft.junctions[0];
      const straight = junction?.connectors.find(
        (c) => c.from === 0 && c.fromLane === 1 && c.to === 4,
      );
      if (straight) straight.to = 6;
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: no connector from segment 0 lane 1 to segment 4",
    ]);
  });

  it("reports a segment from which the goal cannot be reached", () => {
    const source: LevelSource = {
      id: "dead-end",
      parSeconds: 60,
      nodes: [
        { id: "a", at: [0, 0], control: "turnaround" },
        { id: "b", at: [0, 300], control: "none" },
        { id: "c", at: [0, 600], control: "turnaround" },
      ],
      roads: [
        {
          id: "in",
          from: "a",
          to: "b",
          lanes: [1, 0],
          limitKmh: 50,
          kerbM: [{ direction: "forward", from: 0, to: 200 }],
        },
        { id: "out", from: "b", to: "c", lanes: [1, 0], limitKmh: 50 },
      ],
      crossings: [],
      traffic: [],
      start: { road: "in", direction: "forward", atM: 10 },
      goal: { road: "in", direction: "forward", fromM: 100, toM: 140 },
      guide: ["in"],
    };
    expect(validateLevel(buildLevel(source))).toEqual([
      "segment 1: the goal cannot be reached from it",
    ]);
  });

  it("reports a red phase longer than the red light penalty", () => {
    const source = crossroads({ lights: true });
    const [centre, ...rest] = source.nodes;
    if (!centre) throw new Error("no centre");
    const slow = { ...centre, lightSeconds: { green: 18, yellow: 3 } };
    const errors = validateLevel(
      buildLevel({ ...source, nodes: [slow, ...rest] }),
    );
    expect(errors).toEqual([
      "junction 0: red for segment 0 lasts longer than 20 s",
      "junction 0: red for segment 3 lasts longer than 20 s",
      "junction 0: red for segment 5 lasts longer than 20 s",
      "junction 0: red for segment 7 lasts longer than 20 s",
    ]);
    const limit = { ...centre, lightSeconds: { green: 17, yellow: 3 } };
    expect(
      validateLevel(buildLevel({ ...source, nodes: [limit, ...rest] })),
    ).toEqual([]);
  });

  it("reports a number that is not an integer", () => {
    const level = broken((draft) => {
      draft.parTicks += 0.5;
      const shape = draft.segments[3]?.shape[1];
      if (shape) shape[0] += 0.25;
    });
    expect(validateLevel(level)).toEqual([
      "level.parTicks is not an integer",
      "level.segments.3.shape.1.0 is not an integer",
    ]);
    expect(levelSchema.safeParse(level).success).toBe(false);
  });
});
