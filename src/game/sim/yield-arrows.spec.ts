import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { mustYield } from "./gates";
import { connectorOf, junctionOf, type Level } from "./level";
import { codesOf, coming, enter, type NpcSeed } from "./testing";
import { kmh } from "./units";

const SOUTH_IN = 0;
const NORTH_IN = 5;
const LEFT = 1;
const RIGHT = 3;

function arrowed(): Level {
  const source = crossroads();
  return buildLevel({
    ...source,
    roads: source.roads.map((road) =>
      road.id === "north"
        ? {
            ...road,
            laneArrows: {
              backward: [["uturn", "left", "straight"], ["right"]],
            },
          }
        : road,
    ),
  });
}

const plain = buildLevel(crossroads());
const marked = arrowed();

function turnsLeft(level: Level, npc: NpcSeed): string[] {
  return codesOf(enter({ on: level, from: SOUTH_IN, exit: LEFT, npcs: [npc] }));
}

describe("a car that turns left in front of a vehicle 100 ticks away", () => {
  const inLane = (level: Level, lane: number, exits: number[] = []) =>
    coming(level, NORTH_IN, 100, 50, { lane, exits });

  it("gets NO_YIELD when that vehicle's lane may drive straight on", () => {
    expect(turnsLeft(plain, inLane(plain, 1))).toEqual(["NO_YIELD"]);
    expect(turnsLeft(marked, inLane(marked, 0))).toEqual(["NO_YIELD"]);
  });

  it("is not penalised when that lane may only turn right, away from its path", () => {
    expect(turnsLeft(marked, inLane(marked, 1, [RIGHT]))).toEqual([]);
  });
});

describe("a vehicle that waits to turn left", () => {
  const waits = (level: Level, lane: number) => {
    const junction = junctionOf(level, 0);
    const left = junction.connectors.find(
      (one) =>
        one.from === SOUTH_IN && one.fromLane === 0 && one.turn === "left",
    );
    if (!left) throw new Error("no left turn");
    const road = level.segments[NORTH_IN];
    if (!road) throw new Error("no road");
    const other = {
      place: {
        kind: "segment" as const,
        id: NORTH_IN,
        lane,
        pos: road.length - kmh(50) * 100,
      },
      speed: kmh(50),
      laneChange: null,
    };
    return mustYield(level, junction, connectorOf(junction, left.id), [other]);
  };

  it("gives way to a vehicle in a lane that may cross its path", () => {
    expect(waits(plain, 1)).toBe(true);
    expect(waits(marked, 0)).toBe(true);
  });

  it("does not wait for a vehicle in a lane that may only turn away", () => {
    expect(waits(marked, 1)).toBe(false);
  });
});
