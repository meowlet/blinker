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

const town = loadLevel("test-town");
const CLOSE = metres(40);
const QUEUED = metres(15);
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
    facing: npcs.flatMap((npc) =>
      npc.place.kind === "segment" &&
      npc.place.id === road.oppositeId &&
      Math.abs(road.length - npc.place.pos - place.pos) < CLOSE
        ? [npc.spawn]
        : [],
    ),
  };
}

function spawnsOn(road: string, lane = 0): number[] {
  return town.traffic.flatMap((spawn, index) =>
    roadOf(spawn.segmentId) === road && spawn.lane === lane ? [index] : [],
  );
}

function spawnsInto(road: string): number[] {
  const at = town.guide.find((id) => roadOf(id) === road);
  const end = at === undefined ? -1 : segmentOf(town, at).to;
  return town.traffic.flatMap((spawn, index) =>
    segmentOf(town, spawn.segmentId).to === end && spawn.segmentId !== at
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
  const on = (road: string) => seen.filter((now) => now.road === road);
  const behind = (spawn: number, ...roads: string[]) =>
    seen.filter(
      (now) =>
        roads.includes(now.road) &&
        now.ahead.some((other) => other.spawn === spawn),
    );
  const [bus] = spawnsOn("avenue", 1);
  const [turner] = spawnsOn("avenue", 0);
  const [lorry] = spawnsOn("highway");
  const crossers = spawnsInto("bend");

  it("knows the bus, the car that turns back, the lorry and the crossing cars", () => {
    expect([bus, turner, lorry].every((spawn) => spawn !== undefined)).toBe(
      true,
    );
    expect(crossers.length).toBeGreaterThan(5);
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

  it("stands at the crossing while someone walks over it", () => {
    const waits = on("depot").filter(
      (now) => now.standing && now.walker === "crossing",
    );
    expect(waits.length).toBeGreaterThan(seconds(1));
  });

  it("comes up behind the bus on the avenue and changes lane to pass it", () => {
    const near = behind(bus ?? -1, "avenue");
    expect(near.length).toBeGreaterThan(seconds(1));
    expect(near.length).toBeLessThan(seconds(10));
    expect(near.at(0)).toMatchObject({ lane: 1, leavingFor: null });
    expect(near.some((now) => now.lane === 1 && now.leavingFor === 0)).toBe(
      true,
    );
    expect(on("avenue").at(-1)).toMatchObject({ lane: 0, leavingFor: null });
  });

  it("stands behind the car that turns back at the red light of the avenue", () => {
    const queued = behind(turner ?? -1, "avenue").filter(
      (now) =>
        now.standing &&
        now.light === "red" &&
        now.ahead.some(({ gap }) => gap < QUEUED),
    );
    expect(queued.length).toBeGreaterThan(seconds(1));
  });

  it("gives way at the roundabout to a car already on it", () => {
    const waits = on("merge").filter((now) => now.givesTo.length > 0);
    expect(waits.length).toBeGreaterThan(seconds(1));
  });

  it("follows the lorry off the highway and meets cars coming the other way", () => {
    expect(behind(lorry ?? -1, "highway").length).toBeGreaterThan(seconds(5));
    expect(behind(lorry ?? -1, "highway", "bend").length).toBeGreaterThan(
      seconds(20),
    );
    const facing = new Set(on("highway").flatMap((now) => now.facing));
    expect(facing.size).toBeGreaterThanOrEqual(2);
  });

  it("gives way to a crossing car where the bend meets the priority road", () => {
    const waits = on("bend").filter((now) =>
      now.givesTo.some((spawn) => crossers.includes(spawn)),
    );
    expect(waits.length).toBeGreaterThan(seconds(1));
  });
});
