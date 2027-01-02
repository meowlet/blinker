import { describe, expect, it } from "vitest";

import { kmh, metres } from "@/game/sim/units";

import { straightRoad } from "../src/fixtures";
import { buildLevel } from "./build";
import { connectorsFrom, segmentOf, withRoad } from "./testing";

describe("road details", () => {
  it("ends a lane where the source says", () => {
    const level = buildLevel(
      withRoad(straightRoad(), "main", {
        laneEnd: { direction: "forward", lane: 1, atM: 200 },
      }),
    );
    expect(segmentOf(level, 0).laneEnds).toEqual([
      { lane: 1, at: metres(200) },
    ]);
    expect(segmentOf(level, 1).laneEnds).toEqual([]);
    expect(() =>
      buildLevel(
        withRoad(straightRoad(), "main", {
          laneEnd: { direction: "forward", lane: 2, atM: 200 },
        }),
      ),
    ).toThrow(/lane end/);
  });

  it("lowers the limit from where a zone starts, on its own direction only", () => {
    const level = buildLevel(
      withRoad(straightRoad({ limitKmh: 80 }), "main", {
        limitZonesM: [{ direction: "forward", fromM: 600, kmh: 30 }],
      }),
    );
    expect(segmentOf(level, 0).limits).toEqual([
      { from: 0, mkmh: kmh(80) },
      { from: metres(600), mkmh: kmh(30) },
    ]);
    expect(segmentOf(level, 1).limits).toEqual([{ from: 0, mkmh: kmh(80) }]);
  });

  it("forbids entry in the direction that leaves the named node", () => {
    const fromStart = buildLevel(
      withRoad(straightRoad(), "main", { noEntryFrom: "from" }),
    );
    expect(fromStart.segments.map((s) => s.noEntry)).toEqual([true, false]);
    const fromEnd = buildLevel(
      withRoad(straightRoad(), "main", { noEntryFrom: "to" }),
    );
    expect(fromEnd.segments.map((s) => s.noEntry)).toEqual([false, true]);
  });

  it("draws solid centre ranges on both directions, mirrored", () => {
    const level = buildLevel(
      withRoad(straightRoad({ lanes: 1 }), "main", {
        centreSolidM: [
          [100, 250],
          [900, 2000],
        ],
      }),
    );
    const length = metres(976);
    expect(segmentOf(level, 0).solid).toEqual([
      { from: metres(100), to: metres(250), boundary: 0 },
      { from: metres(900), to: length, boundary: 0 },
    ]);
    expect(segmentOf(level, 1).solid).toEqual([
      { from: length - metres(250), to: length - metres(100), boundary: 0 },
      { from: 0, to: length - metres(900), boundary: 0 },
    ]);
  });

  it("makes lane lines solid for the last 30 m before a junction by default", () => {
    const level = buildLevel(straightRoad({ lanes: 3 }));
    const length = metres(976);
    const last30 = { from: length - metres(30), to: length };
    for (const segment of level.segments)
      expect(segment.solid).toEqual([
        { ...last30, boundary: 1 },
        { ...last30, boundary: 2 },
      ]);
    expect(buildLevel(straightRoad({ lanes: 1 })).segments[0]?.solid).toEqual(
      [],
    );
    const longer = buildLevel(
      withRoad(straightRoad(), "main", { lineSolidBeforeJunctionM: 50 }),
    );
    expect(longer.segments[0]?.solid).toEqual([
      { from: length - metres(50), to: length, boundary: 1 },
    ]);
    const none = buildLevel(
      withRoad(straightRoad(), "main", { lineSolidBeforeJunctionM: 0 }),
    );
    expect(none.segments[0]?.solid).toEqual([]);
  });

  it("places kerbs on their own direction, measured along it", () => {
    const level = buildLevel(
      withRoad(straightRoad(), "main", {
        kerbM: [
          { direction: "forward", from: 0, to: 60 },
          { direction: "backward", from: 0, to: 80, noStopping: true },
          { direction: "backward", from: 80, to: 200 },
        ],
      }),
    );
    expect(segmentOf(level, 0).kerb).toEqual([
      { from: 0, to: metres(60), noStopping: false },
    ]);
    expect(segmentOf(level, 1).kerb).toEqual([
      { from: 0, to: metres(80), noStopping: true },
      { from: metres(80), to: metres(200), noStopping: false },
    ]);
  });

  it("carries the median and builds a one-way road as one segment", () => {
    const median = buildLevel(straightRoad({ median: true }));
    expect(median.segments.every((s) => s.median)).toBe(true);
    const [near, far] = [
      connectorsFrom(median, 0, 0)[0],
      connectorsFrom(buildLevel(straightRoad()), 0, 0)[0],
    ];
    expect(near?.shape[0]).toEqual([2_750, 988_000]);
    expect(far?.shape[0]).toEqual([1_750, 988_000]);

    const source = straightRoad();
    const oneWay = buildLevel({
      ...withRoad(source, "main", { lanes: [2, 0] }),
    });
    expect(oneWay.segments).toHaveLength(1);
    expect(oneWay.segments[0]?.oppositeId).toBeNull();
    expect(oneWay.junctions[1]?.connectors).toEqual([]);
    expect(oneWay.junctions[1]?.exits).toEqual([
      { from: 0, to: [], straight: null },
    ]);
  });

  it("places crossings, traffic, the start and the goal in sim units", () => {
    const source = straightRoad();
    const level = buildLevel({
      ...source,
      grip: 700,
      crossings: [
        {
          road: "main",
          atM: 180,
          widthM: 4,
          periodS: 20,
          offsetS: 5,
          waitS: 4,
          crossS: 6,
        },
      ],
      traffic: [
        {
          atSecond: 2.5,
          road: "main",
          direction: "backward",
          lane: 1,
          atM: 150,
          kmh: 25,
          exits: [0, 1],
        },
      ],
    });
    const length = metres(976);
    const timing = { period: 1200, offset: 300, wait: 240, cross: 360 };
    expect(level.crossings).toEqual([
      { segmentId: 0, from: metres(180), to: metres(184), ...timing },
      {
        segmentId: 1,
        from: length - metres(184),
        to: length - metres(180),
        ...timing,
      },
    ]);
    expect(level.traffic).toEqual([
      {
        kind: "car",
        tick: 150,
        segmentId: 1,
        lane: 1,
        pos: metres(150),
        mkmh: kmh(25),
        exits: [0, 1],
      },
    ]);
    expect(level.grip).toBe(700);
    expect(level.goal).toEqual({
      segmentId: 0,
      from: metres(876),
      to: metres(916),
    });
    expect(() =>
      buildLevel({ ...source, start: { ...source.start, atM: 5000 } }),
    ).toThrow(/off segment/);
  });
});
