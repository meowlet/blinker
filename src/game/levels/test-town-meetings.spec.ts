import { describe, expect, it } from "vitest";

import { frontOn } from "@/game/sim/collision";
import { crossingPhase } from "@/game/sim/crossings";
import { connectorAhead } from "@/game/sim/exits";
import { mustYield } from "@/game/sim/gates";
import { segmentOf } from "@/game/sim/level";
import { lightAt } from "@/game/sim/lights";
import type { RunState } from "@/game/sim/run-state";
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
  standing: boolean;
  crawling: boolean;
  light: string | null;
  walker: string | null;
  gives: boolean;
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
    standing: car.speed === 0 && tick > seconds(2),
    crawling: car.speed < CRAWL,
    light: junction?.lights ? lightAt(junction, place.id, tick) : null,
    walker: crossing ? crossingPhase(crossing, tick) : null,
    gives:
      next !== null &&
      atLine &&
      mustYield(town, next.junction, next.connector, npcs, -1, WATCHED),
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

describe("what a lawful run meets in the test town", () => {
  const seen: Seen[] = [];
  const flight = fly(town, (state) => {
    const now = look(state);
    if (now) seen.push(now);
    return pilot(town, state, LAWFUL);
  });
  const on = (road: string) => seen.filter((now) => now.road === road);
  const followed = (...roads: string[]) => {
    const ticks = new Map<number, number>();
    for (const { ahead } of seen.filter((now) => roads.includes(now.road)))
      for (const { spawn } of ahead)
        ticks.set(spawn, (ticks.get(spawn) ?? 0) + 1);
    return [...ticks.values()];
  };

  it("still delivers without a penalty", () => {
    expect(flight.end.status).toBe("delivered");
    expect(flight.log).toEqual([]);
  });

  it("stands at the crossing while someone walks over it", () => {
    const waits = on("depot").filter(
      (now) => now.standing && now.walker === "crossing",
    );
    expect(waits.length).toBeGreaterThan(seconds(1));
  });

  it("comes up behind the bus on the avenue and leaves its lane", () => {
    const behind = followed("avenue").filter((ticks) => ticks < seconds(10));
    expect(behind.some((ticks) => ticks > seconds(1))).toBe(true);
  });

  it("stands behind another car at the red light of the avenue", () => {
    const queued = on("avenue").filter(
      (now) =>
        now.standing &&
        now.light === "red" &&
        now.ahead.some(({ gap }) => gap < QUEUED),
    );
    expect(queued.length).toBeGreaterThan(seconds(1));
  });

  it("gives way at the roundabout to a car already on it", () => {
    const waits = on("merge").filter((now) => now.crawling && now.gives);
    expect(waits.length).toBeGreaterThan(seconds(1));
  });

  it("follows the lorry off the highway and meets cars coming the other way", () => {
    expect(Math.max(0, ...followed("highway"))).toBeGreaterThan(seconds(5));
    expect(Math.max(0, ...followed("highway", "bend"))).toBeGreaterThan(
      seconds(20),
    );
    const facing = new Set(on("highway").flatMap((now) => now.facing));
    expect(facing.size).toBeGreaterThanOrEqual(2);
  });

  it("is never held up behind a car at the last light", () => {
    const queued = on("major-w").filter(
      (now) => now.standing && now.ahead.length > 0,
    );
    expect(queued).toEqual([]);
  });
});
