import { describe, expect, it } from "vitest";

import { validateLevel } from "../schema";
import { crossroads, straightRoad, teeJunction } from "../src/fixtures";
import { buildLevel } from "./build";
import { exitsFrom, exitsFromStart, fiveWay, junctionAhead } from "./testing";

describe("default exits", () => {
  it("names the default exit of each arm", () => {
    const cross = buildLevel(crossroads());
    expect(cross.junctions[0]?.exits).toEqual([
      { from: 0, to: [1, 2, 4, 6], straight: 2 },
      { from: 3, to: [2, 4, 6, 1], straight: 2 },
      { from: 5, to: [4, 6, 1, 2], straight: 2 },
      { from: 7, to: [6, 1, 2, 4], straight: 2 },
    ]);
    const tee = buildLevel(teeJunction());
    expect(tee.junctions[0]?.exits.map((e) => e.straight)).toEqual([
      null,
      1,
      2,
    ]);
    expect(junctionAhead(buildLevel(straightRoad()), 0).exits).toEqual([
      { from: 0, to: [1], straight: null },
    ]);
  });

  it("picks the straight exit that deviates least from the way in", () => {
    const source = crossroads();
    const level = buildLevel({
      ...source,
      nodes: [
        ...source.nodes,
        { id: "nnw", at: [-100, 200], control: "turnaround" },
      ],
      roads: [
        ...source.roads,
        { id: "slip", from: "c", to: "nnw", lanes: [1, 1], limitKmh: 40 },
      ],
    });
    expect(exitsFromStart(level).map((e) => e.turn)).toEqual([
      "uturn",
      "left",
      "straight",
      "straight",
      "right",
    ]);
    expect(junctionAhead(level, 0).exits[0]).toEqual({
      from: 0,
      to: [1, 2, 8, 4, 6],
      straight: 3,
    });
  });

  it("orders the exits of a five-way junction from left to right", () => {
    const level = buildLevel(fiveWay());
    expect(validateLevel(level)).toEqual([]);
    expect(exitsFrom(level, 0)).toEqual([
      { to: 1, turn: "uturn" },
      { to: 8, turn: "left" },
      { to: 6, turn: "left" },
      { to: 2, turn: "straight" },
      { to: 4, turn: "right" },
    ]);
    expect(exitsFrom(level, 9)).toEqual([
      { to: 8, turn: "uturn" },
      { to: 6, turn: "left" },
      { to: 2, turn: "left" },
      { to: 4, turn: "left" },
      { to: 1, turn: "right" },
    ]);
    expect(level.junctions[0]?.exits.map((e) => e.straight)).toEqual([
      3,
      2,
      null,
      null,
      null,
    ]);
  });
});
