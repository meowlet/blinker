import { describe, expect, it } from "vitest";

import { kmh, metres, seconds } from "@/game/sim/units";

import { levelSchema, validateLevel } from "../schema";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "../src/fixtures";
import { buildLevel } from "./build";
import {
  connectorsFrom,
  everyNumberIsInteger,
  exitsFromStart,
  junctionAhead,
} from "./testing";

describe("buildLevel", () => {
  it("builds a crossroads with lights", () => {
    const cross = buildLevel(crossroads({ lights: true }));
    expect(validateLevel(cross)).toEqual([]);
    expect(cross.segments).toHaveLength(8);
    const fromSouth = cross.junctions[0]?.exits.find(
      (e) => e.from === cross.start.segmentId,
    );
    expect(fromSouth?.to).toHaveLength(4);
    const turns = connectorsFrom(cross, cross.start.segmentId, 0).map(
      (c) => c.turn,
    );
    expect(turns).toEqual(["uturn", "left", "straight", "right"]);
    expect(everyNumberIsInteger(cross)).toBe(true);
    expect(levelSchema.safeParse(cross).success).toBe(true);
  });

  it("gives the same output every time", () => {
    for (const source of [crossroads, teeJunction, roundabout, straightRoad])
      expect(JSON.stringify(buildLevel(source()))).toBe(
        JSON.stringify(buildLevel(source())),
      );
  });

  it("orders the exits of a tee from left to right", () => {
    const tee = buildLevel(teeJunction());
    expect(validateLevel(tee)).toEqual([]);
    expect(exitsFromStart(tee).map((e) => e.turn)).toEqual([
      "uturn",
      "left",
      "right",
    ]);
  });

  it("builds a straight road between two turnaround nodes", () => {
    const level = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }));
    expect(validateLevel(level)).toEqual([]);
    expect(level.segments).toHaveLength(2);
    const [forward, backward] = level.segments;
    expect(forward?.length).toBe(metres(1976));
    expect(backward?.length).toBe(metres(1976));
    expect(forward?.oppositeId).toBe(1);
    expect(backward?.oppositeId).toBe(0);
    expect(forward?.limits).toEqual([{ from: 0, mkmh: kmh(90) }]);
    expect(forward?.shape).toEqual([
      [0, 12_000],
      [0, 1_988_000],
    ]);
    expect(backward?.shape).toEqual([
      [0, 1_988_000],
      [0, 12_000],
    ]);
    expect(level.parTicks).toBe(seconds(120));
    expect(level.grip).toBe(1000);
    expect(level.start).toEqual({ segmentId: 0, pos: metres(20) });
    expect(level.guide).toEqual([0]);
    expect(level.junctions.map((j) => j.roundabout)).toEqual([false, false]);
  });

  it("gives a turnaround node only u-turn connectors, one per lane", () => {
    const level = buildLevel(straightRoad());
    const turns = connectorsFrom(level, 0);
    expect(turns.map((c) => [c.fromLane, c.toLane, c.turn])).toEqual([
      [0, 0, "uturn"],
      [1, 1, "uturn"],
    ]);
    expect(turns.every((c) => c.to === 1 && c.safeMkmh === kmh(15))).toBe(true);
    expect(junctionAhead(level, 0).exits).toEqual([
      { from: 0, to: [1], straight: null },
    ]);
  });

  it("sets the safe speed of a connector from its turn", () => {
    const cross = buildLevel(crossroads());
    const safe = connectorsFrom(cross, cross.start.segmentId, 0).map(
      (c) => c.safeMkmh,
    );
    expect(safe).toEqual([kmh(15), kmh(30), kmh(50), kmh(30)]);
  });
});
