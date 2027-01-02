import { describe, expect, it } from "vitest";

import { validateLevel } from "../schema";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "../src/fixtures";
import { buildLevel } from "./build";
import { connectorsFrom, fiveWay, sampledGapMm, withRoad } from "./testing";

const NEAR_MM = 2_000;
const SAMPLING_MM = 25;

const medianCrossroads = () =>
  withRoad(crossroads({ lights: true }), "south", { median: true });

describe("connector conflicts", { timeout: 30_000 }, () => {
  it("lists exactly the pairs that pass within 2 m or share a target lane", () => {
    const sources = [
      crossroads(),
      teeJunction(),
      roundabout(),
      straightRoad(),
      fiveWay(),
      medianCrossroads(),
    ];
    let near = 0;
    let far = 0;
    for (const source of sources)
      for (const junction of buildLevel(source).junctions)
        for (const a of junction.connectors)
          for (const b of junction.connectors) {
            if (a.id >= b.id) continue;
            const listed = a.conflicts.includes(b.id);
            expect(b.conflicts.includes(a.id)).toBe(listed);
            if (a.from === b.from && a.fromLane === b.fromLane) {
              expect(listed).toBe(false);
              continue;
            }
            const gap = sampledGapMm(a.shape, b.shape, SAMPLING_MM);
            if (Math.abs(gap - NEAR_MM) <= SAMPLING_MM) continue;
            const sameTarget = a.to === b.to && a.toLane === b.toLane;
            const name = `${source.id} junction ${junction.id}: ${a.id} and ${b.id}, ${Math.round(gap)} mm apart`;
            expect([name, listed]).toEqual([name, gap < NEAR_MM || sameTarget]);
            if (gap < NEAR_MM) near++;
            else far++;
          }
    expect(near).toBeGreaterThan(100);
    expect(far).toBeGreaterThan(100);
  });

  it("keeps the lanes of a median road clear of the median at a junction", () => {
    const level = buildLevel(medianCrossroads());
    expect(validateLevel(level)).toEqual([]);
    expect(level.segments.map((s) => s.median)).toEqual([
      true,
      true,
      ...Array.from({ length: 6 }, () => false),
    ]);
    const [uturn, , straight] = connectorsFrom(level, 0, 0);
    expect(uturn?.turn).toBe("uturn");
    expect(uturn?.shape[0]).toEqual([2_750, -12_000]);
    expect(uturn?.shape.at(-1)).toEqual([-2_750, -12_000]);
    expect(straight?.shape[0]).toEqual([2_750, -12_000]);
    expect(straight?.shape.at(-1)).toEqual([1_750, 12_000]);
    const plain = connectorsFrom(buildLevel(crossroads()), 0, 0)[0];
    expect(plain?.shape[0]).toEqual([1_750, -12_000]);
  });
});
