import { describe, expect, it } from "vitest";

import { kmh, metres } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { buildLevel } from "./build";
import type { LevelSource } from "./source";
import {
  connectorsFrom,
  everyNumberIsInteger,
  segmentOf,
  shapeLengthM,
  withRoad,
} from "./testing";

describe("arc road", () => {
  const source: LevelSource = {
    id: "bend",
    parSeconds: 60,
    nodes: [
      { id: "a", at: [450, 500], control: "turnaround" },
      { id: "b", at: [250, 500], control: "none" },
      { id: "c", at: [200, 250], control: "turnaround" },
    ],
    roads: [
      {
        id: "lead",
        from: "a",
        to: "b",
        lanes: [1, 1],
        limitKmh: 60,
        limitZonesM: [{ direction: "forward", fromM: 120, kmh: 30 }],
        kerbM: [{ direction: "forward", from: 0, to: 60 }],
      },
      {
        id: "bend",
        from: "b",
        to: "c",
        lanes: [1, 1],
        limitKmh: 30,
        arc: { radiusM: 50, side: "left", safeKmh: 30 },
        kerbM: [{ direction: "forward", from: 150, to: 220 }],
      },
    ],
    crossings: [],
    traffic: [],
    start: { road: "lead", direction: "forward", atM: 0 },
    goal: { road: "bend", direction: "forward", fromM: 160, toM: 200 },
    guide: ["lead", "bend"],
  };
  const level = buildLevel(source);
  const [forward, backward] = [segmentOf(level, 2), segmentOf(level, 3)];

  it("turns with the given radius, then runs straight to its end node", () => {
    expect(validateLevel(level)).toEqual([]);
    expect(everyNumberIsInteger(level)).toBe(true);
    const quarterTurn = (Math.PI * 50) / 2;
    expect(shapeLengthM(forward.shape)).toBeCloseTo(quarterTurn + 200 - 24, 1);
    expect(forward.shape.at(-1)).toEqual([200_000, 262_000]);
    expect(forward.shape.at(-2)?.[0]).toBe(200_000);
    for (const [x, y] of forward.shape.slice(0, -1))
      expect(Math.hypot(x - 250_000, y - 450_000)).toBeCloseTo(50_000, -1);
    expect(connectorsFrom(level, 0, 0).map((c) => c.turn)).toEqual([
      "uturn",
      "straight",
    ]);
  });

  it("marks the curve with its safe speed on both directions", () => {
    expect(backward.length).toBe(forward.length);
    expect(backward.shape).toEqual(forward.shape.toReversed());
    const [curve] = forward.curves;
    expect(forward.curves).toHaveLength(1);
    expect(curve?.from).toBe(0);
    expect((curve?.to ?? 0) / metres(1)).toBeCloseTo(
      (Math.PI * 50) / 2 - 12,
      1,
    );
    expect(curve?.safeMkmh).toBe(kmh(30));
    expect(backward.curves).toEqual([
      {
        from: forward.length - (curve?.to ?? 0),
        to: forward.length,
        safeMkmh: kmh(30),
      },
    ]);
    expect(segmentOf(level, 0).curves).toEqual([]);
  });

  it("turns right when asked", () => {
    const right = buildLevel({
      ...withRoad(source, "bend", {
        arc: { radiusM: 50, side: "right", safeKmh: 30 },
      }),
      nodes: [
        ...source.nodes.slice(0, 2),
        { id: "c", at: [200, 750], control: "turnaround" },
      ],
    });
    expect(validateLevel(right)).toEqual([]);
    expect(segmentOf(right, 2).shape.at(-1)).toEqual([200_000, 738_000]);
    expect(segmentOf(right, 2).length).toBe(forward.length);
  });

  it("refuses an arc that does not continue exactly one straight road", () => {
    expect(() =>
      buildLevel({
        ...source,
        roads: source.roads.slice(1),
        start: { road: "bend", direction: "forward", atM: 0 },
        guide: ["bend"],
      }),
    ).toThrow(/arc/);
  });
});
