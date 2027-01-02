import { frontOn } from "@/game/sim/collision";
import { crossingPhase } from "@/game/sim/crossings";
import { connectorAhead } from "@/game/sim/exits";
import { mustYield } from "@/game/sim/gates";
import { segmentOf, type Level } from "@/game/sim/level";
import { lightAt } from "@/game/sim/lights";
import type { RunState } from "@/game/sim/run-state";
import { kmh, metres, seconds } from "@/game/sim/units";

const CLOSE = metres(40);
const AT_LINE = metres(5);
const CRAWL = kmh(8);
const WATCHED = seconds(6);
const ROADS = ["depot", "avenue", "merge", "highway", "bend", "major-w"];

export type Seen = {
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

export function roadOf(town: Level, segmentId: number): string {
  const ring = segmentOf(town, segmentId).ring;
  const index = town.guide.filter((id) => !segmentOf(town, id).ring);
  return ring ? "ring" : (ROADS[index.indexOf(segmentId)] ?? "other");
}

export function look(town: Level, state: RunState): Seen | null {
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
    road: roadOf(town, place.id),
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

export function shiftedBy(town: Level, ticks: number): Level {
  return {
    ...town,
    traffic: town.traffic.map((spawn) =>
      spawn.tick === 0
        ? spawn
        : { ...spawn, tick: Math.max(1, spawn.tick + ticks) },
    ),
  };
}

export function watching(now: Seen): boolean {
  return (
    now.ahead.length +
      now.beside.length +
      now.held.length +
      now.facing.length +
      now.givesTo.length >
    0
  );
}

export function longestAlone(seen: readonly Seen[]): number {
  let longest = 0;
  let alone = 0;
  for (const now of seen) {
    alone = watching(now) ? 0 : alone + 1;
    longest = Math.max(longest, alone);
  }
  return longest;
}

export function lorriesPassed(town: Level, seen: readonly Seen[]): number[] {
  const passed = new Set(
    seen
      .filter((now) => ["highway", "bend", "major-w"].includes(now.road))
      .flatMap((now) => now.beside),
  );
  return [...passed].filter((spawn) => town.traffic[spawn]?.kind === "lorry");
}
