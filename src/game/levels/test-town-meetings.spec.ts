import { describe, expect, it } from "vitest";

import { frontOn } from "@/game/sim/collision";
import { crossingPhase } from "@/game/sim/crossings";
import { connectorAhead } from "@/game/sim/exits";
import { mustYield } from "@/game/sim/gates";
import { segmentOf } from "@/game/sim/level";
import { lightAt } from "@/game/sim/lights";
import type { RunState } from "@/game/sim/run-state";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { kmh, metres, seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { BUS_KMH, LORRY_KMH } from "./src/test-town-traffic";

const town = loadLevel("test-town");
const CLOSE = metres(40);
const AT_LINE = metres(5);
const CRAWL = kmh(8);
const WATCHED = seconds(6);
const ROADS = ["depot", "avenue", "merge", "highway", "bend", "major-w"];

type Seen = {
  road: string;
  lane: number;
  leavingFor: number | null;
  standing: boolean;
  crawling: boolean;
  light: string | null;
  walker: string | null;
  givesTo: number[];
  ahead: { spawn: number; gap: number }[];
  beside: number[];
  held: number[];
  facing: number[];
};

function roadOf(segmentId: number): string {
  const ring = segmentOf(town, segmentId).ring;
  const index = town.guide.filter((id) => !segmentOf(town, id).ring);
  return ring ? "ring" : (ROADS[index.indexOf(segmentId)] ?? "other");
}

function look(state: RunState): Seen | null {
  const { car, npcs, tick } = state;
  const { place } = car;
  if (place.kind !== "segment") return null;
  const road = segmentOf(town, place.id);
  const junction = town.junctions[road.to];
  const next =
    place.lane < road.lanes
      ? connectorAhead(town, place.id, place.lane, car.exit)
      : null;
  const atLine = road.length - place.pos < AT_LINE;
  const crossing = town.crossings.find(
    (entry) => entry.segmentId === place.id && entry.from >= place.pos,
  );
  return {
    road: roadOf(place.id),
    lane: place.lane,
    leavingFor: car.laneChange?.to ?? null,
    standing: car.speed === 0 && tick > seconds(2),
    crawling: car.speed < CRAWL,
    light: junction?.lights ? lightAt(junction, place.id, tick) : null,
    walker: crossing ? crossingPhase(crossing, tick) : null,
    givesTo:
      next !== null && atLine && car.speed < CRAWL
        ? npcs.flatMap((npc) =>
            mustYield(town, next.junction, next.connector, [npc], -1, WATCHED)
              ? [npc.spawn]
              : [],
          )
        : [],
    ahead: npcs.flatMap((npc) => {
      const front = frontOn(town, place, npc);
      const gap = front === null ? -1 : front - place.pos;
      return gap >= 0 && gap < CLOSE ? [{ spawn: npc.spawn, gap }] : [];
    }),
    beside: npcs.flatMap((npc) =>
      Array.from({ length: road.lanes }, (_, lane) => lane).some((lane) => {
        if (lane === place.lane) return false;
        const front = frontOn(town, { ...place, lane }, npc);
        return (
          front !== null && front >= place.pos && front - place.pos < CLOSE
        );
      })
        ? [npc.spawn]
        : [],
    ),
    held: npcs.flatMap((npc) => {
      if (npc.place.kind !== "segment" || npc.speed !== 0) return [];
      const other = segmentOf(town, npc.place.id);
      const waits =
        other.id !== road.id &&
        other.to === road.to &&
        other.length - npc.place.pos < 2 * AT_LINE;
      return waits ? [npc.spawn] : [];
    }),
    facing: npcs.flatMap((npc) =>
      npc.place.kind === "segment" &&
      npc.place.id === road.oppositeId &&
      Math.abs(road.length - npc.place.pos - place.pos) < CLOSE
        ? [npc.spawn]
        : [],
    ),
  };
}

function reachingEndOf(road: string): number[] {
  const at = town.guide.find((id) => roadOf(id) === road);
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
    const now = look(state);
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
    const lorries = [...passed].filter(
      (spawn) => town.traffic[spawn]?.mkmh === kmh(LORRY_KMH),
    );
    expect(lorries.length).toBeGreaterThanOrEqual(1);
    expect(lorries).toHaveLength(passed.size);
    expect(on("highway").every((now) => now.ahead.length === 0)).toBe(true);
    expect(flight.end.tick).toBeGreaterThanOrEqual(seconds(120));
    expect(flight.end.tick).toBeLessThanOrEqual(seconds(150));
  });

  it("meets a vehicle coming the other way along the solid centre line of the highway", () => {
    const highway = town.guide.find((id) => roadOf(id) === "highway") ?? -1;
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

  it("is never without a vehicle to watch or a light to stop for longer than 20 seconds", () => {
    let longest = 0;
    let alone = 0;
    for (const now of seen) {
      const busy =
        now.ahead.length +
          now.beside.length +
          now.held.length +
          now.facing.length +
          now.givesTo.length >
          0 ||
        now.light === "red" ||
        now.light === "yellow";
      alone = busy ? 0 : alone + 1;
      longest = Math.max(longest, alone);
    }
    expect(longest).toBeLessThan(seconds(20));
  });
});
