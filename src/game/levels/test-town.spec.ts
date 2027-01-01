import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { initialState, type RunState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { toEvents, type ScriptEntry } from "@/game/sim/testing";
import { POS_PER_METRE } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import type { Direction } from "./build/source";
import { loadLevel } from "./index";
import { levelSchema, validateLevel } from "./schema";
import { testTownSource } from "./src/test-town";

const town = loadLevel("test-town");

function segmentIdOf(roadId: string, direction: Direction): number {
  let next = 0;
  for (const road of testTownSource.roads) {
    const forward = road.lanes[0] > 0 ? next++ : null;
    const backward = road.lanes[1] > 0 ? next++ : null;
    if (road.id !== roadId) continue;
    const id = direction === "forward" ? forward : backward;
    if (id === null) throw new Error(`road ${roadId} has no ${direction} way`);
    return id;
  }
  throw new Error(`unknown road ${roadId}`);
}

function exitsOf(level: Level, segmentId: number): number[] {
  const junction = level.junctions[level.segments[segmentId]?.to ?? -1];
  return junction?.exits.find((exits) => exits.from === segmentId)?.to ?? [];
}

function routeLengthM(level: Level, route: readonly number[]): number {
  let total = 0;
  route.forEach((id, index) => {
    total += level.segments[id]?.length ?? 0;
    const next = route[index + 1];
    if (next === undefined) return;
    const lengths = level.junctions
      .flatMap((junction) => junction.connectors)
      .filter((connector) => connector.from === id && connector.to === next)
      .map((connector) => connector.length);
    total += Math.min(...lengths);
  });
  return total / POS_PER_METRE;
}

function reachesGoalFromEverySegment(level: Level): boolean {
  return level.segments.every((origin) => {
    const seen = new Set([origin.id]);
    const queue = [origin.id];
    for (let id = queue.shift(); id !== undefined; id = queue.shift())
      for (const to of exitsOf(level, id)) {
        if (seen.has(to)) continue;
        seen.add(to);
        queue.push(to);
      }
    return seen.has(level.goal.segmentId);
  });
}

function run(script: readonly ScriptEntry[], ticks: number): RunState[] {
  const events = toEvents(script);
  const quiet = { ...town, traffic: [] };
  const states = [initialState(quiet)];
  for (let n = 0; n < ticks; n++) {
    const state = states[n];
    if (!state) break;
    states.push(
      step(
        quiet,
        state,
        events.filter((event) => event.tick === state.tick),
      ),
    );
  }
  return states;
}

function segmentsVisited(states: readonly RunState[]): number[] {
  const visited: number[] = [];
  for (const { car } of states)
    if (car.place.kind === "segment" && visited.at(-1) !== car.place.id)
      visited.push(car.place.id);
  return visited;
}

describe("the test town", () => {
  it("is valid", () => {
    expect(validateLevel(town)).toEqual([]);
  });

  it("is the committed build of its source", () => {
    expect(town).toEqual(buildLevel(testTownSource));
  });

  it("has a route of about 1.6 kilometres", () => {
    expect(routeLengthM(town, town.guide)).toBeGreaterThan(1_500);
    expect(routeLengthM(town, town.guide)).toBeLessThan(1_700);
  });

  it("follows the guide through every station to the goal", () => {
    const roads = [
      ["depot", "forward"],
      ["avenue", "forward"],
      ["merge", "forward"],
      ["highway", "forward"],
      ["bend", "forward"],
      ["major-w", "forward"],
      ["delivery", "forward"],
      ["delivery", "backward"],
    ] as const;
    const onRoads = town.guide.filter((id) => !town.segments[id]?.ring);
    expect(onRoads).toEqual(roads.map(([id, way]) => segmentIdOf(id, way)));
    expect(town.guide.filter((id) => town.segments[id]?.ring)).toHaveLength(3);
    expect(town.guide.at(-1)).toBe(town.goal.segmentId);
  });

  it("offers three exits and a U-turn where major-w meets N10", () => {
    const exits = exitsOf(town, segmentIdOf("major-w", "forward"));
    expect(exits).toHaveLength(4);
    expect(exits[0]).toBe(segmentIdOf("major-w", "backward"));
  });

  it("names every vehicle a car, but the slow one a bus and the 40 km/h ones lorries", () => {
    const kinds = (mkmh: number) =>
      new Set(
        town.traffic
          .filter((spawn) => spawn.mkmh === mkmh)
          .map((spawn) => spawn.kind),
      );
    expect(kinds(25_000)).toEqual(new Set(["bus"]));
    expect(kinds(40_000)).toEqual(new Set(["lorry"]));
    expect(town.traffic.every((spawn) => spawn.kind !== undefined)).toBe(true);
    const others = town.traffic.filter(
      (spawn) => spawn.mkmh !== 25_000 && spawn.mkmh !== 40_000,
    );
    expect(new Set(others.map((spawn) => spawn.kind))).toEqual(
      new Set(["car"]),
    );
  });

  it("refuses a vehicle of an unknown kind", () => {
    const [first, ...rest] = town.traffic;
    const odd = { ...town, traffic: [{ ...first, kind: "tram" }, ...rest] };
    expect(levelSchema.safeParse(town).success).toBe(true);
    expect(levelSchema.safeParse(odd).success).toBe(false);
  });

  it("has a four-arm roundabout", () => {
    expect(town.junctions.filter((j) => j.roundabout)).toHaveLength(4);
  });

  it("leads back to the goal from every segment", () => {
    expect(reachesGoalFromEverySegment(town)).toBe(true);
  });

  it("lets the car leave the kerb, pass N2 and drive onto the avenue", () => {
    const states = run(
      [
        [0, "signalLeft", "press"],
        [500, "laneLeft", "press"],
        [500, "throttle", "press"],
        [640, "exitRight", "press"],
        [640, "signalRight", "press"],
      ],
      3_000,
    );
    expect(segmentsVisited(states).slice(0, 2)).toEqual([
      segmentIdOf("depot", "forward"),
      segmentIdOf("avenue", "forward"),
    ]);
  });
});
