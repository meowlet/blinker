import type { Level, Segment } from "@/game/sim/level";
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

function guideOf(
  source: LevelSource,
  roads: BuiltRoad[],
  segments: Segment[],
  goal: Segment,
): number[] {
  const first = source.guide[0];
  if (first !== source.start.road)
    throw new Error("the guide must begin with the start road");
  const route = [wayOf(roads, first, source.start.direction)];
  const onRoads = new Set(
    roads.flatMap((road) => DIRECTIONS.map((d) => road[d]?.segment)),
  );
  const ringSegments = segments.filter((segment) => !onRoads.has(segment));
  const stepTo = (candidates: Segment[], name: string): void => {
    for (let hops = 0; hops <= segments.length; hops++) {
      const junction = at(route, -1).to;
      const found = candidates.find((segment) => segment.from === junction);
      const ring = ringSegments.find((segment) => segment.from === junction);
      const step = found ?? ring;
      if (!step) break;
      route.push(step);
      if (found) return;
    }
    throw new Error(`the guide cannot reach ${name}`);
  };
  for (const id of source.guide.slice(1)) {
    const road = roadOf(roads, id);
    stepTo(
      DIRECTIONS.flatMap((d) => (road[d] ? [road[d].segment] : [])),
      `road ${id}`,
    );
  }
  if (at(route, -1) !== goal) stepTo([goal], "the goal");
  return route.map((segment) => segment.id);
}

export function place(
  source: LevelSource,
  roads: BuiltRoad[],
  segments: Segment[],
): Pick<Level, "crossings" | "traffic" | "start" | "goal" | "guide"> {
  const start = wayOf(roads, source.start.road, source.start.direction);
  const goal = wayOf(roads, source.goal.road, source.goal.direction);
  return {
    crossings: source.crossings.flatMap((crossing) =>
      DIRECTIONS.flatMap((direction) => {
        const segment = roadOf(roads, crossing.road)[direction]?.segment;
        if (!segment) return [];
        const end = crossing.atM + crossing.widthM;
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
      if (spawn.lane < 0 || spawn.lane >= segment.lanes)
        throw new Error(`road ${spawn.road} has no lane ${spawn.lane}`);
      return {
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
    guide: guideOf(source, roads, segments, goal),
  };
}
