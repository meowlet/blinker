import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { loadLevel } from "@/game/levels/index";
import { crossroads } from "@/game/levels/src/fixtures";

import { givesWay } from "./sign-places";

describe("givesWay", () => {
  const town = loadLevel("test-town");

  it("marks the four ring entries and the side roads of both priority junctions in the test town", () => {
    const marked = town.segments
      .filter((segment) => givesWay(town, segment))
      .map((segment) => segment.id);
    expect(marked).toEqual([10, 13, 15, 17, 21, 27, 29]);
  });

  it("marks no approach of a junction with lights", () => {
    const built = buildLevel(crossroads({ lights: true }));
    const yielding = (lights: boolean) => ({
      ...built,
      junctions: built.junctions.map((junction) => ({
        ...junction,
        lights: lights ? junction.lights : null,
        connectors: junction.connectors.map((connector) => ({
          ...connector,
          yieldTo: connector.turn === "straight" ? [0] : [],
        })),
      })),
    });
    const marked = (level: typeof built) =>
      level.segments.filter((segment) => givesWay(level, segment)).length;
    expect(built.junctions.some((junction) => junction.lights)).toBe(true);
    expect(marked(yielding(true))).toBe(0);
    expect(marked(yielding(false))).toBe(4);
  });

  it("marks no approach that yields only when turning left", () => {
    const unlit = {
      ...town,
      junctions: town.junctions.map((junction) => ({
        ...junction,
        lights: null,
        connectors: junction.connectors.map((connector) =>
          connector.turn === "left" || connector.turn === "uturn"
            ? connector
            : { ...connector, yieldTo: [] },
        ),
      })),
    };
    expect(
      unlit.junctions.some((junction) =>
        junction.connectors.some((connector) => connector.yieldTo.length > 0),
      ),
    ).toBe(true);
    expect(
      unlit.segments.filter((segment) => givesWay(unlit, segment)),
    ).toEqual([]);
  });
});
