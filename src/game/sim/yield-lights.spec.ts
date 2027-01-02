import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import type { Body } from "./collision";
import { connectorOf, junctionOf } from "./level";
import { lightAt } from "./lights";
import { judgeCrossing } from "./rules";
import { codesOf, coming, enter } from "./testing";

const lit = buildLevel(crossroads({ lights: true }));
const SOUTH_IN = 0;
const NORTH_IN = 5;
const LEFT = 1;
const YELLOW_FROM = 480;
const RED_FROM = 660;

function turnLeftAt(tick: number): string[] {
  return codesOf(
    enter({
      on: lit,
      from: SOUTH_IN,
      exit: LEFT,
      tick,
      npcs: [coming(lit, NORTH_IN, 100, 50)],
    }),
  );
}

describe("a car that turns left across an arm with lights", () => {
  const centre = junctionOf(lit, 0);

  it("must give way to a vehicle that comes on yellow", () => {
    expect(lightAt(centre, NORTH_IN, YELLOW_FROM + 20)).toBe("yellow");
    expect(turnLeftAt(YELLOW_FROM + 20)).toEqual(["NO_YIELD"]);
    expect(turnLeftAt(YELLOW_FROM - 20)).toEqual(["NO_YIELD"]);
  });

  it("owes nothing to a vehicle whose light is red, from the same tick its own turns red", () => {
    const ticks = [-3, -2, -1, 0, 1, 2].map((n) => RED_FROM + n);
    const seen = ticks.map(turnLeftAt);
    for (const codes of seen)
      expect(codes.includes("NO_YIELD")).toBe(!codes.includes("RED_LIGHT"));
    expect(seen[0]).toEqual(["NO_YIELD"]);
    expect(seen[5]).toEqual(["RED_LIGHT"]);
  });
});

describe("a vehicle on a connector with the number of one the car gives way to", () => {
  const town = loadLevel("test-town");
  const entry = junctionOf(town, 6);
  const connector = connectorOf(entry, 0);
  const judge = (junctionId: number) => {
    const other: Body = {
      place: { kind: "connector", id: 2, junctionId, pos: 0 },
      speed: 0,
      via: null,
      laneChange: null,
    };
    return judgeCrossing(
      town,
      {
        kind: "enter",
        junction: entry,
        connector,
        signal: "left",
        signalTicks: 100,
        changingLane: false,
        couldStopOnYellow: null,
      },
      0,
      [other],
    ).codes;
  };

  it("counts in the junction the car enters and not in another", () => {
    expect(connector.yieldTo).toContain(2);
    expect(judge(6)).toEqual(["NO_YIELD"]);
    expect(judge(7)).toEqual([]);
  });
});
