import type { Graphics } from "pixi.js";

import type { Level, Segment, Turn } from "@/game/sim/level";

import {
  ARROW_HALF_LENGTH_M,
  ARROW_STROKE_M,
  arrowFor,
  MERGE_ARROW,
  type ArrowPoint,
  type ArrowShape,
} from "./arrow-shapes";
import { laneOffsetM, offsetRight, pointAt } from "./geometry";
import { COLOR, WORLD_PER_M } from "./palette";
import { laneEndM, lengthM, posToM, toWorld } from "./road-shapes";

export const BEFORE_JUNCTION_M = [10, 40];
export const BEFORE_LANE_END_M = [10, 32, 54];
const CLEAR_M = ARROW_HALF_LENGTH_M + 2;

export type ArrowPlace = {
  segmentId: number;
  lane: number;
  atM: number;
  turns: ReadonlySet<Turn> | "merge";
};

function clearOf(level: Level, segment: Segment, atM: number): boolean {
  if (atM < CLEAR_M || atM > lengthM(segment) - CLEAR_M) return false;
  return level.crossings.every(
    (crossing) =>
      crossing.segmentId !== segment.id ||
      atM + CLEAR_M < posToM(segment, crossing.from) ||
      atM - CLEAR_M > posToM(segment, crossing.to),
  );
}

export function arrowPlaces(level: Level): ArrowPlace[] {
  const places: ArrowPlace[] = [];
  for (const segment of level.segments) {
    if (segment.ring) continue;
    const end = lengthM(segment);
    const add = (lane: number, atM: number, turns: ArrowPlace["turns"]) => {
      if (clearOf(level, segment, atM))
        places.push({ segmentId: segment.id, lane, atM, turns });
    };
    for (const { lane, at } of segment.laneEnds)
      for (const before of BEFORE_LANE_END_M)
        add(lane, posToM(segment, at) - before, "merge");
    const junction = level.junctions[segment.to];
    if (segment.lanes < 2 || !junction) continue;
    for (let lane = 0; lane < segment.lanes; lane++) {
      if (laneEndM(segment, lane) < end) continue;
      const turns = new Set(
        junction.connectors
          .filter(
            (c) => c.from === segment.id && c.fromLane === lane && c.legal,
          )
          .map((c) => c.turn),
      );
      if (turns.size === 0) continue;
      for (const before of BEFORE_JUNCTION_M) add(lane, end - before, turns);
    }
  }
  return places;
}

function stamp(
  target: Graphics,
  segment: Segment,
  place: ArrowPlace,
  shape: ArrowShape,
): void {
  const pose = pointAt(segment.shape, place.atM);
  const origin = offsetRight(pose, laneOffsetM(segment, place.lane));
  const ahead = { x: Math.cos(pose.heading), y: Math.sin(pose.heading) };
  const flat = (points: readonly ArrowPoint[]) =>
    points.flatMap(([along, across]) => {
      const point = toWorld({
        x: origin.x + ahead.x * along + ahead.y * across,
        y: origin.y + ahead.y * along - ahead.x * across,
      });
      return [point.x, point.y];
    });
  for (const stroke of shape.strokes)
    target.poly(flat(stroke), false).stroke({
      width: ARROW_STROKE_M * WORLD_PER_M,
      color: COLOR.laneArrow,
      join: "round",
    });
  for (const head of shape.heads) target.poly(flat(head)).fill(COLOR.laneArrow);
}

export function drawLaneArrows(level: Level, target: Graphics): void {
  for (const place of arrowPlaces(level)) {
    const segment = level.segments[place.segmentId];
    if (!segment) continue;
    const shape = place.turns === "merge" ? MERGE_ARROW : arrowFor(place.turns);
    stamp(target, segment, place, shape);
  }
}
