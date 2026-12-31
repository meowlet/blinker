import { describe, expect, it } from "vitest";

import { crossroads, straightRoad, teeJunction } from "../src/fixtures";
import { buildLevel } from "./build";
import type { LevelSource, NodeSource, RoadSource } from "./source";
import { withRoad } from "./testing";

const road = (change: Partial<RoadSource>): LevelSource =>
  withRoad(straightRoad(), "main", change);

function withNode(id: string, change: Partial<NodeSource>): LevelSource {
  const source = teeJunction();
  return {
    ...source,
    nodes: source.nodes.map((node) =>
      node.id === id ? { ...node, ...change } : node,
    ),
  };
}

const withCentre = (change: Partial<NodeSource>): LevelSource =>
  withNode("c", change);

const crossing = {
  road: "main",
  atM: 180,
  widthM: 4,
  periodS: 20,
  offsetS: 0,
  waitS: 3,
  crossS: 6,
};
const car = {
  atSecond: 0,
  road: "main",
  direction: "forward" as const,
  lane: 0,
  atM: 100,
  kmh: 30,
  exits: [],
};

describe("a bad source", () => {
  const plain = straightRoad();
  const cases: [string, LevelSource, RegExp][] = [
    ["a road from an unknown node", road({ from: "x" }), /unknown node x/],
    ["a road to an unknown node", road({ to: "x" }), /unknown node x/],
    [
      "an unknown priority road",
      withCentre({ control: "priority", priorityRoad: ["west", "x"] }),
      /unknown road x/,
    ],
    [
      "a priority node without a priority road",
      withCentre({ control: "priority" }),
      /node c: a priority node needs its priority road/,
    ],
    [
      "a crossing on an unknown road",
      { ...plain, crossings: [{ ...crossing, road: "x" }] },
      /unknown road x/,
    ],
    [
      "traffic on an unknown road",
      { ...plain, traffic: [{ ...car, road: "x" }] },
      /unknown road x/,
    ],
    [
      "a start on an unknown road",
      { ...plain, start: { ...plain.start, road: "x" } },
      /unknown road x/,
    ],
    [
      "a goal on an unknown road",
      { ...plain, goal: { ...plain.goal, road: "x" } },
      /unknown road x/,
    ],
    [
      "a guide through an unknown road",
      { ...plain, guide: ["main", "x"] },
      /unknown road x/,
    ],
    [
      "two nodes with one id",
      {
        ...plain,
        nodes: [...plain.nodes, { id: "a", at: [5, 5], control: "none" }],
      },
      /duplicate node a/,
    ],
    [
      "two roads with one id",
      { ...plain, roads: [...plain.roads, ...plain.roads] },
      /duplicate road main/,
    ],
    [
      "a crossing past the end",
      { ...plain, crossings: [{ ...crossing, atM: 974 }] },
      /road main: a crossing is off the road/,
    ],
    [
      "a crossing before the start",
      { ...plain, crossings: [{ ...crossing, atM: -1 }] },
      /road main: a crossing is off the road/,
    ],
    [
      "a kerb past the end",
      road({ kerbM: [{ direction: "forward", from: 0, to: 2000 }] }),
      /road main: a kerb is off the road/,
    ],
    [
      "a kerb before the start",
      road({ kerbM: [{ direction: "forward", from: -5, to: 60 }] }),
      /road main: a kerb is off the road/,
    ],
    [
      "a reversed kerb",
      road({ kerbM: [{ direction: "forward", from: 60, to: 0 }] }),
      /road main: a kerb range is reversed/,
    ],
    [
      "a reversed solid centre line",
      road({ centreSolidM: [[250, 100]] }),
      /road main: a solid centre range is reversed/,
    ],
    [
      "a lane end past the end",
      road({ laneEnd: { direction: "forward", lane: 1, atM: 977 } }),
      /road main: its lane end is off the road/,
    ],
    [
      "a negative lane end",
      road({ laneEnd: { direction: "forward", lane: 1, atM: -1 } }),
      /road main: its lane end is off the road/,
    ],
    [
      "a lane end on a lane that does not exist",
      road({ laneEnd: { direction: "forward", lane: 2, atM: 200 } }),
      /road main: its lane end is off the road/,
    ],
    [
      "a lane end on a negative lane",
      road({ laneEnd: { direction: "forward", lane: -1, atM: 200 } }),
      /road main: its lane end is off the road/,
    ],
    [
      "a lane end on a direction without lanes",
      road({
        lanes: [2, 0],
        laneEnd: { direction: "backward", lane: 0, atM: 200 },
      }),
      /road main: its lane end is off the road/,
    ],
    [
      "a start past the end",
      { ...plain, start: { ...plain.start, atM: 5000 } },
      /off segment 0/,
    ],
    [
      "a negative start",
      { ...plain, start: { ...plain.start, atM: -1 } },
      /off segment 0/,
    ],
    [
      "a goal past the end",
      { ...plain, goal: { ...plain.goal, toM: 5000 } },
      /off segment 0/,
    ],
    [
      "a reversed goal",
      { ...plain, goal: { ...plain.goal, fromM: 900, toM: 880 } },
      /the goal range is reversed/,
    ],
    [
      "traffic past the end",
      { ...plain, traffic: [{ ...car, atM: 5000 }] },
      /off segment 0/,
    ],
    [
      "negative traffic",
      { ...plain, traffic: [{ ...car, atM: -1 }] },
      /off segment 0/,
    ],
    [
      "traffic on a lane that does not exist",
      { ...plain, traffic: [{ ...car, lane: 2 }] },
      /road main has no lane 2/,
    ],
    [
      "traffic on a fractional lane",
      { ...plain, traffic: [{ ...car, lane: 0.5 }] },
      /road main has no lane 0.5/,
    ],
    [
      "a road without lanes",
      road({ lanes: [0, 0] }),
      /road main: its lane counts/,
    ],
    [
      "a priority road that does not touch its node",
      withNode("w", { priorityRoad: ["west", "east"] }),
      /node w: priority road east does not touch it/,
    ],
    [
      "a crossing with a zero period",
      { ...plain, crossings: [{ ...crossing, periodS: 0 }] },
      /crossing 0: its period is not above 0/,
    ],
    ["a zero speed limit", road({ limitKmh: 0 }), /road main: its limit/],
    ["a negative speed limit", road({ limitKmh: -30 }), /road main: its limit/],
    [
      "a road under 20 m between its stop lines",
      straightRoad({ lengthM: 43 }),
      /road main is shorter than 20 m/,
    ],
  ];

  it.each(cases)("throws on %s", (_, source, message) => {
    expect(() => buildLevel(source)).toThrow(message);
  });

  it("accepts a road of exactly 20 m", () => {
    expect(() =>
      buildLevel({
        ...straightRoad({ lengthM: 44 }),
        start: { road: "main", direction: "forward", atM: 2 },
        goal: { road: "main", direction: "forward", fromM: 5, toM: 15 },
        roads: [
          {
            id: "main",
            from: "a",
            to: "b",
            lanes: [1, 1],
            limitKmh: 30,
            kerbM: [{ direction: "forward", from: 0, to: 20 }],
          },
        ],
      }),
    ).not.toThrow();
    expect(() =>
      buildLevel({ ...plain, crossings: [{ ...crossing, atM: 972 }] }),
    ).toThrow(/crossing 0: it leaves no room for a vehicle before the end/);
    expect(() => buildLevel(crossroads())).not.toThrow();
  });
});
