import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";

import { buildLevel } from "./build/build";
import type { LevelSource } from "./build/source";
import { levelSchema, validateLevel } from "./schema";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "./src/fixtures";

function broken(change: (level: Level) => void): Level {
  const level = structuredClone(buildLevel(crossroads({ lights: true })));
  change(level);
  return level;
}

describe("validateLevel", () => {
  it("accepts every fixture", () => {
    for (const source of [crossroads, teeJunction, roundabout, straightRoad]) {
      const level = buildLevel(source());
      expect(validateLevel(level)).toEqual([]);
      expect(levelSchema.parse(level)).toEqual(level);
    }
  });

  it("reports a length that is more than 0.5 m off the shape", () => {
    const segment = broken((level) => {
      const first = level.segments[0];
      if (first) first.length += 216_000;
    });
    expect(validateLevel(segment)).toEqual([
      "segment 0: length is more than 0.5 m off its shape",
    ]);
    const connector = broken((level) => {
      const first = level.junctions[0]?.connectors[2];
      if (first) first.length -= 216_000;
    });
    expect(validateLevel(connector)).toEqual([
      "junction 0 connector 2: length is more than 0.5 m off its shape",
    ]);
    const close = broken((level) => {
      const first = level.segments[0];
      if (first) first.length += 100_000;
    });
    expect(validateLevel(close)).toEqual([]);
  });

  it("reports a lane and exit without a connector outside a roundabout", () => {
    const level = broken((draft) => {
      const junction = draft.junctions[0];
      if (junction)
        junction.connectors = junction.connectors.filter(
          (c) => !(c.from === 0 && c.fromLane === 1 && c.to === 4),
        );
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
        { id: "in", from: "a", to: "b", lanes: [1, 0], limitKmh: 50 },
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
