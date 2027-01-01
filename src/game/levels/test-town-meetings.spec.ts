import { describe, expect, it } from "vitest";

import { segmentOf } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { kmh, seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { BUS_KMH } from "./src/test-town-traffic";
import {
  longestAlone,
  look,
  lorriesPassed,
  roadOf,
  type Seen,
} from "./testing-meetings";

const town = loadLevel("test-town");

function reachingEndOf(road: string): number[] {
  const at = town.guide.find((id) => roadOf(town, id) === road);
  const end = at === undefined ? -1 : segmentOf(town, at).to;
  return town.traffic.flatMap((spawn, index) =>
    spawn.segmentId !== at && segmentOf(town, spawn.segmentId).to === end
      ? [index]
      : [],
  );
}

describe("what a lawful run meets in the test town", () => {
  const seen: Seen[] = [];
  const flight = fly(town, (state) => {
    const now = look(town, state);
    if (now) seen.push(now);
    return pilot(town, state, LAWFUL);
  });
  const on = (...roads: string[]) =>
    seen.filter((now) => roads.includes(now.road));
  const behind = (spawn: number, ...roads: string[]) =>
    on(...roads).filter((now) =>
      now.ahead.some((other) => other.spawn === spawn),
    );
  const bus = town.traffic.findIndex((spawn) => spawn.mkmh === kmh(BUS_KMH));
  const crossers = reachingEndOf("bend");
  it("knows the bus and the cars that cross the end of the bend", () => {
    expect(bus).toBeGreaterThanOrEqual(0);
    expect(crossers.length).toBeGreaterThan(10);
  });

  it("still delivers without a penalty and with three stars", () => {
    expect(flight.end.status).toBe("delivered");
    expect(flight.log).toEqual([]);
    expect(scoreRun(town, flight.end).stars).toBe(3);
  });

  it("would keep its stars if it missed one more green of the slowest light", () => {
    const cycles = town.junctions.flatMap(({ lights }) =>
      (lights?.phases ?? []).map(
        (phase) => phase.green + phase.yellow + phase.red,
      ),
    );
    expect(flight.end.tick + Math.max(...cycles)).toBeLessThanOrEqual(
      town.parTicks,
    );
  });

  it("sees the crossing walked over as it sets off and finds it clear when it gets there", () => {
    const road = on("depot");
    expect(road.some((now) => now.walker === "crossing")).toBe(true);
    expect(road.findLast((now) => now.walker !== null)?.walker).toBe("clear");
    expect(road.every((now) => !now.standing)).toBe(true);
    expect(road.length).toBeLessThan(seconds(15));
  });

  it("comes up behind the bus on the avenue and changes lane to pass it", () => {
    const near = behind(bus, "avenue");
    expect(near.length).toBeGreaterThan(seconds(1));
    expect(near.length).toBeLessThan(seconds(10));
    expect(near.at(0)).toMatchObject({ lane: 1, leavingFor: null });
    expect(near.some((now) => now.lane === 1 && now.leavingFor === 0)).toBe(
      true,
    );
    expect(on("avenue").at(-1)).toMatchObject({ lane: 0, leavingFor: null });
    expect(
      on("avenue")
        .at(-1)
        ?.ahead.map((other) => other.spawn),
    ).not.toContain(bus);
  });

  it("passes lorries in the right lane from the highway to the last junction, with its own lane clear", () => {
    const passed = new Set(
      on("highway", "bend", "major-w").flatMap((now) => now.beside),
    );
    const lorries = lorriesPassed(town, seen);
    expect(lorries.length).toBeGreaterThanOrEqual(1);
    expect(lorries).toHaveLength(passed.size);
    expect(on("highway").every((now) => now.ahead.length === 0)).toBe(true);
    expect(flight.end.tick).toBeGreaterThanOrEqual(seconds(120));
    expect(flight.end.tick).toBeLessThanOrEqual(seconds(150));
  });

  it("meets a vehicle coming the other way along the solid centre line of the highway", () => {
    const highway =
      town.guide.find((id) => roadOf(town, id) === "highway") ?? -1;
    const { solid, length } = segmentOf(town, highway);
    expect(solid).toContainEqual({ boundary: 0, from: 0, to: length });
    const facing = new Set(on("highway").flatMap((now) => now.facing));
    expect(facing.size).toBeGreaterThanOrEqual(1);
  });

  it("has the cars of the side road wait for it where the bend meets them", () => {
    const waited = on("bend").filter((now) => now.held.length > 0);
    const held = new Set(waited.flatMap((now) => now.held));
    expect(waited.length).toBeGreaterThan(seconds(1));
    expect([...held].every((spawn) => crossers.includes(spawn))).toBe(true);
    expect(on("bend").every((now) => now.givesTo.length === 0)).toBe(true);
  });

  it("is never without a vehicle to watch for longer than 15 seconds", () => {
    expect(longestAlone(seen)).toBeLessThan(seconds(15));
  });
});
