import { LANE_WIDTH_MM, MEDIAN_WIDTH_MM } from "@/game/levels/layout";
import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
  type Segment,
} from "@/game/sim/level";
import type { Car, Place } from "@/game/sim/run-state";
import { LANE_CHANGE_TICKS } from "@/game/sim/tuning";

export type Shape = readonly (readonly [number, number])[];
export type Point = { x: number; y: number };
export type Pose = Point & { heading: number };

const MM_PER_M = 1000;
export const LANE_WIDTH_M = LANE_WIDTH_MM / MM_PER_M;
export const HALF_MEDIAN_M = MEDIAN_WIDTH_MM / MM_PER_M / 2;

export function shapeLengthM(shape: Shape): number {
  let total = 0;
  for (let n = 1; n < shape.length; n++) {
    const [ax, ay] = shape[n - 1] ?? [0, 0];
    const [bx, by] = shape[n] ?? [0, 0];
    total += Math.hypot(bx - ax, by - ay);
  }
  return total / MM_PER_M;
}

export function vertexDistancesM(shape: Shape): number[] {
  const distances = [0];
  let total = 0;
  for (let n = 1; n < shape.length; n++) {
    const [ax, ay] = shape[n - 1] ?? [0, 0];
    const [bx, by] = shape[n] ?? [0, 0];
    total += Math.hypot(bx - ax, by - ay);
    distances.push(total / MM_PER_M);
  }
  return distances;
}

function pieceHeading(shape: Shape, end: number): number {
  const [ax, ay] = shape[end - 1] ?? [0, 0];
  const [bx, by] = shape[end] ?? [0, 0];
  return Math.atan2(by - ay, bx - ax);
}

function vertexHeading(shape: Shape, vertex: number): number {
  const last = shape.length - 1;
  if (vertex <= 0) {
    const first = pieceHeading(shape, 1);
    if (last < 2) return first;
    return first - turnBetween(first, pieceHeading(shape, 2)) / 2;
  }
  if (vertex >= last) {
    const final = pieceHeading(shape, last);
    if (last < 2) return final;
    return final + turnBetween(pieceHeading(shape, last - 1), final) / 2;
  }
  const before = pieceHeading(shape, vertex);
  return before + turnBetween(before, pieceHeading(shape, vertex + 1)) / 2;
}

export function pointAt(shape: Shape, distanceM: number): Pose {
  let left = Math.max(0, distanceM) * MM_PER_M;
  let pose: Pose = { x: 0, y: 0, heading: 0 };
  for (let n = 1; n < shape.length; n++) {
    const [ax, ay] = shape[n - 1] ?? [0, 0];
    const [bx, by] = shape[n] ?? [0, 0];
    const piece = Math.hypot(bx - ax, by - ay);
    if (piece === 0) continue;
    const along = Math.min(left, piece) / piece;
    const from = vertexHeading(shape, n - 1);
    pose = {
      x: (ax + (bx - ax) * along) / MM_PER_M,
      y: (ay + (by - ay) * along) / MM_PER_M,
      heading: from + turnBetween(from, vertexHeading(shape, n)) * along,
    };
    if (left <= piece) return pose;
    left -= piece;
  }
  return pose;
}

export function offsetRight(pose: Pose, byM: number): Pose {
  return {
    x: pose.x + Math.sin(pose.heading) * byM,
    y: pose.y - Math.cos(pose.heading) * byM,
    heading: pose.heading,
  };
}

export function innerEdgeM(segment: Segment): number {
  return segment.median ? HALF_MEDIAN_M : 0;
}

export function laneOffsetM(segment: Segment, lane: number): number {
  const inner = innerEdgeM(segment);
  if (lane < 0) return -(inner + (-lane - 0.5) * LANE_WIDTH_M);
  return inner + (lane + 0.5) * LANE_WIDTH_M;
}

export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  if (turn > Math.PI) return turn - 2 * Math.PI;
  if (turn < -Math.PI) return turn + 2 * Math.PI;
  return turn;
}

export function blendPoses(from: Pose, to: Pose, amount: number): Pose {
  return {
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
    heading: from.heading + turnBetween(from.heading, to.heading) * amount,
  };
}

function alongShape(shape: Shape, pos: number, length: number): Pose {
  const part = length > 0 ? Math.min(1, Math.max(0, pos / length)) : 0;
  return pointAt(shape, part * shapeLengthM(shape));
}

export function placePose(
  level: Level,
  place: Place,
  laneChange: Car["laneChange"] = null,
): Pose {
  if (place.kind === "connector") {
    const connector = connectorOf(
      junctionOf(level, place.junctionId),
      place.id,
    );
    return alongShape(connector.shape, place.pos, connector.length);
  }
  const segment = segmentOf(level, place.id);
  const centre = alongShape(segment.shape, place.pos, segment.length);
  const settled = laneOffsetM(segment, place.lane);
  if (laneChange === null) return offsetRight(centre, settled);
  const target = laneOffsetM(segment, laneChange.to);
  const remaining = laneChange.ticksLeft / LANE_CHANGE_TICKS;
  return offsetRight(centre, target + (settled - target) * remaining);
}

export function carPose(level: Level, car: Car): Pose {
  return placePose(level, car.place, car.laneChange);
}
