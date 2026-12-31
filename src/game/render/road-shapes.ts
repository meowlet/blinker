import type { Level, Segment } from "@/game/sim/level";

import {
  innerEdgeM,
  LANE_WIDTH_M,
  offsetRight,
  pointAt,
  shapeLengthM,
  vertexDistancesM,
  type Point,
  type Pose,
  type Shape,
} from "./geometry";
import { WORLD_PER_M } from "./palette";

export const TAPER_M = 20;
const SMOOTH_M = 0.5;

export type Offset = number | ((atM: number) => number);

export function toWorld(point: Point): Point {
  return { x: point.x * WORLD_PER_M, y: -point.y * WORLD_PER_M };
}

export function lengthM(segment: Segment): number {
  return shapeLengthM(segment.shape);
}

export function posToM(segment: Segment, pos: number): number {
  return (pos / segment.length) * lengthM(segment);
}

export function smoothPose(shape: Shape, atM: number): Pose {
  const total = shapeLengthM(shape);
  const at = Math.min(total, Math.max(0, atM));
  const here = pointAt(shape, at);
  const before = pointAt(shape, Math.max(0, at - SMOOTH_M));
  const after = pointAt(shape, Math.min(total, at + SMOOTH_M));
  return {
    ...here,
    heading: Math.atan2(after.y - before.y, after.x - before.x),
  };
}

export function lanesAt(segment: Segment, atM: number): number {
  let lanes = segment.lanes;
  for (const end of segment.laneEnds) {
    const past = atM - posToM(segment, end.at);
    if (past >= TAPER_M) lanes -= 1;
    else if (past > 0) lanes -= past / TAPER_M;
  }
  return lanes;
}

export function outerEdgeM(segment: Segment, atM: number): number {
  return innerEdgeM(segment) + lanesAt(segment, atM) * LANE_WIDTH_M;
}

export function laneEndM(segment: Segment, lane: number): number {
  let end = lengthM(segment);
  for (const { lane: ending, at } of segment.laneEnds)
    if (ending === lane) end = Math.min(end, posToM(segment, at));
  return end;
}

function stations(segment: Segment, fromM: number, toM: number): number[] {
  const marks = [fromM, toM];
  for (const at of vertexDistancesM(segment.shape))
    if (at > fromM && at < toM) marks.push(at);
  for (const end of segment.laneEnds)
    for (const at of [
      posToM(segment, end.at),
      posToM(segment, end.at) + TAPER_M,
    ])
      if (at > fromM && at < toM) marks.push(at);
  return marks.sort((a, b) => a - b);
}

function valueOf(offset: Offset, atM: number): number {
  return typeof offset === "number" ? offset : offset(atM);
}

export function edgePoint(segment: Segment, atM: number, offset: Offset) {
  return toWorld(
    offsetRight(smoothPose(segment.shape, atM), valueOf(offset, atM)),
  );
}

export function ribbon(
  segment: Segment,
  fromM: number,
  toM: number,
  left: Offset,
  right: Offset,
): number[] {
  const marks = stations(segment, fromM, toM);
  const near: number[] = [];
  const far: number[] = [];
  for (const at of marks) {
    const a = edgePoint(segment, at, left);
    const b = edgePoint(segment, at, right);
    near.push(a.x, a.y);
    far.unshift(b.x, b.y);
  }
  return [...near, ...far];
}

export function shapeToWorld(shape: Shape): number[] {
  const flat: number[] = [];
  for (const [x, y] of shape) {
    const point = toWorld({ x: x / 1000, y: y / 1000 });
    flat.push(point.x, point.y);
  }
  return flat;
}

export function junctionCorners(level: Level, junctionId: number): Point[] {
  const corners: Point[] = [];
  for (const segment of level.segments) {
    const ends = [
      ...(segment.to === junctionId ? [lengthM(segment)] : []),
      ...(segment.from === junctionId ? [0] : []),
    ];
    const inner = segment.ring ? LANE_WIDTH_M / 2 : 0;
    for (const at of ends) {
      corners.push(edgePoint(segment, at, inner));
      corners.push(edgePoint(segment, at, outerEdgeM(segment, at)));
    }
  }
  return corners;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

export function convexHull(points: readonly Point[]): number[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const build = (input: readonly Point[]): Point[] => {
    const chain: Point[] = [];
    for (const point of input) {
      for (;;) {
        const last = chain.at(-1);
        const prior = chain.at(-2);
        if (!last || !prior || cross(prior, last, point) > 0) break;
        chain.pop();
      }
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  const hull = [...build(sorted), ...build(sorted.toReversed())];
  return hull.flatMap((point) => [point.x, point.y]);
}
