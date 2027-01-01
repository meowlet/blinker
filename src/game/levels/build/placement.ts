import type { Junction, Level, Segment } from "@/game/sim/level";
import { kmh, metres, seconds } from "@/game/sim/units";

import { at } from "./geometry";
import { roadRange, type BuiltRoad, type Carriageway } from "./roads";
import type { Direction, LevelSource } from "./source";

const DIRECTIONS: Direction[] = ["forward", "backward"];

function roadOf(roads: BuiltRoad[], id: string): BuiltRoad {
  const road = roads.find((candidate) => candidate.source.id === id);
  if (!road) throw new Error(`unknown road ${id}`);
  return road;
}

function wayOf(roads: BuiltRoad[], id: string, direction: Direction): Segment {
  const way: Carriageway | null = roadOf(roads, id)[direction];
  if (!way) throw new Error(`road ${id} has no ${direction} lanes`);
  return way.segment;
}

function posOn(segment: Segment, atM: number): number {
  const pos = metres(atM);
  if (pos < 0 || pos > segment.length)
    throw new Error(`${atM} m is off segment ${segment.id}`);
  return pos;
}

function hop(
  route: Segment[],
  targets: Segment[],
  segments: Segment[],
  junctions: Junction[],
): boolean {
  const origin = at(route, -1).id;
  const cameFrom = new Map<number, number>();
  let frontier = [origin];
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const id of frontier)
      for (const connector of at(junctions, at(segments, id).to).connectors) {
        if (connector.from !== id || cameFrom.has(connector.to)) continue;
        cameFrom.set(connector.to, id);
        const reached = at(segments, connector.to);
        if (targets.includes(reached)) {
          const trail = [reached];
          for (
            let back = cameFrom.get(reached.id);
            back !== undefined && back !== origin;
            back = cameFrom.get(back)
          )
            trail.unshift(at(segments, back));
          route.push(...trail);
          return true;
        }
        if (reached.ring) next.push(reached.id);
      }
    frontier = next;
  }
  return false;
}

function guideOf(
  source: LevelSource,
  roads: BuiltRoad[],
  segments: Segment[],
  junctions: Junction[],
  goal: Segment,
): number[] {
  const first = source.guide[0];
  if (first !== source.start.road)
    throw new Error("the guide must begin with the start road");
  const route = [wayOf(roads, first, source.start.direction)];
  for (const id of source.guide.slice(1)) {
    const road = roadOf(roads, id);
    const ways = DIRECTIONS.flatMap((d) => (road[d] ? [road[d].segment] : []));
    if (!hop(route, ways, segments, junctions))
      throw new Error(`the guide cannot reach road ${id}`);
  }
  if (at(route, -1) !== goal && !hop(route, [goal], segments, junctions))
    throw new Error("the guide cannot reach the goal");
  return route.map((segment) => segment.id);
}

export function place(
  source: LevelSource,
  roads: BuiltRoad[],
  segments: Segment[],
  junctions: Junction[],
): Pick<Level, "crossings" | "traffic" | "start" | "goal" | "guide"> {
  const start = wayOf(roads, source.start.road, source.start.direction);
  const goal = wayOf(roads, source.goal.road, source.goal.direction);
  return {
    crossings: source.crossings.flatMap((crossing) =>
      DIRECTIONS.flatMap((direction) => {
        const segment = roadOf(roads, crossing.road)[direction]?.segment;
        if (!segment) return [];
        const end = crossing.atM + crossing.widthM;
        if (
          crossing.atM < 0 ||
          end < crossing.atM ||
          metres(end) > segment.length
        )
          throw new Error(`road ${crossing.road}: a crossing is off the road`);
        return [
          {
            ...roadRange(direction, segment.length, crossing.atM, end),
            segmentId: segment.id,
            period: seconds(crossing.periodS),
            offset: seconds(crossing.offsetS),
            wait: seconds(crossing.waitS),
            cross: seconds(crossing.crossS),
          },
        ];
      }),
    ),
    traffic: source.traffic.map((spawn) => {
      const segment = wayOf(roads, spawn.road, spawn.direction);
      const onLane =
        Number.isInteger(spawn.lane) &&
        spawn.lane >= 0 &&
        spawn.lane < segment.lanes;
      if (!onLane)
        throw new Error(`road ${spawn.road} has no lane ${spawn.lane}`);
      return {
        kind: spawn.kind ?? "car",
        tick: seconds(spawn.atSecond),
        segmentId: segment.id,
        lane: spawn.lane,
        pos: posOn(segment, spawn.atM),
        mkmh: kmh(spawn.kmh),
        exits: [...spawn.exits],
      };
    }),
    start: { segmentId: start.id, pos: posOn(start, source.start.atM) },
    goal: {
      from: posOn(goal, source.goal.fromM),
      to: posOn(goal, source.goal.toM),
      segmentId: goal.id,
    },
    guide: guideOf(source, roads, segments, junctions, goal),
  };
}
