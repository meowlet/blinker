import { describe, expect, it } from "vitest";

import { flowSpawns, MIN_HEADWAY_S, type Flow } from "./flows";

const FLOW: Flow = {
  road: "main",
  direction: "forward",
  lane: 0,
  atM: 5,
  kmh: 50,
  exits: [[1], [2, 0], [3]],
  everyS: 10,
  jitterS: 2,
  fromS: 4,
  untilS: 120,
  seed: 7,
};

describe("a flow of traffic", () => {
  const spawns = flowSpawns(FLOW);
  const times = spawns.map((spawn) => spawn.atSecond);

  it("gives the same vehicles for the same seed", () => {
    expect(flowSpawns({ ...FLOW })).toEqual(spawns);
  });

  it("sends cars unless it names another kind of vehicle", () => {
    expect(spawns.every((spawn) => spawn.kind === undefined)).toBe(true);
    const lorries = flowSpawns({ ...FLOW, kind: "lorry" });
    expect(lorries).toHaveLength(spawns.length);
    expect(lorries.every((spawn) => spawn.kind === "lorry")).toBe(true);
  });

  it("gives other times for another seed", () => {
    const other = flowSpawns({ ...FLOW, seed: 8 });
    expect(other.map((spawn) => spawn.atSecond)).not.toEqual(times);
  });

  it("sends one vehicle each period from its first second to its last", () => {
    expect(spawns).toHaveLength(12);
    expect(flowSpawns({ ...FLOW, untilS: 123.9 })).toHaveLength(12);
    expect(flowSpawns({ ...FLOW, untilS: 124 })).toHaveLength(13);
    expect(flowSpawns({ ...FLOW, untilS: 4 })).toHaveLength(1);
  });

  it("keeps every vehicle within the jitter of its slot", () => {
    times.forEach((time, n) => {
      expect(Math.abs(time - (4 + n * 10))).toBeLessThanOrEqual(2);
    });
    expect(new Set(times.map((time, n) => time - n * 10)).size).toBeGreaterThan(
      3,
    );
  });

  it("never lets two vehicles follow closer than the period less twice the jitter", () => {
    times.slice(1).forEach((time, n) => {
      expect(time - (times[n] ?? 0)).toBeGreaterThanOrEqual(10 - 2 * 2);
    });
  });

  it("keeps exact times when there is no jitter", () => {
    const steady = flowSpawns({ ...FLOW, jitterS: 0 });
    expect(steady.map((spawn) => spawn.atSecond)).toEqual(
      steady.map((_, n) => 4 + n * 10),
    );
  });

  it("takes the routes in turn", () => {
    expect(spawns.slice(0, 5).map((spawn) => spawn.exits)).toEqual([
      [1],
      [2, 0],
      [3],
      [1],
      [2, 0],
    ]);
  });

  it("puts every vehicle on the road, lane, spot and speed of the flow", () => {
    for (const spawn of spawns)
      expect(spawn).toMatchObject({
        road: "main",
        direction: "forward",
        lane: 0,
        atM: 5,
        kmh: 50,
      });
  });

  it("refuses a jitter that brings two vehicles closer than the least headway", () => {
    expect(MIN_HEADWAY_S).toBe(3);
    expect(() => flowSpawns({ ...FLOW, everyS: 6, jitterS: 2 })).toThrow(
      /closer than 3 s/,
    );
    expect(() => flowSpawns({ ...FLOW, everyS: 7, jitterS: 2 })).not.toThrow();
  });

  it("refuses a flow that starts before the run, ends before it starts or has no route", () => {
    expect(() => flowSpawns({ ...FLOW, fromS: 1 })).toThrow(/before/);
    expect(() => flowSpawns({ ...FLOW, untilS: 3 })).toThrow(/before/);
    expect(() => flowSpawns({ ...FLOW, exits: [] })).toThrow(/route/);
  });
});
