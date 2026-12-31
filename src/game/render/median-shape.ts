import type { Segment } from "@/game/sim/level";

import { HALF_MEDIAN_M, pointAt, type Pose } from "./geometry";
import { edgePoint, lengthM, stations, toWorld } from "./road-shapes";
import { STOP_LINE_M } from "./stop-lines";

export const MEDIAN_NOSE_SETBACK_M = STOP_LINE_M;
const NOSE_STEPS = 10;

export type MedianSpan = { fromM: number; toM: number };

export function medianSpan(segment: Segment): MedianSpan | null {
  if (!segment.median) return null;
  const inset = MEDIAN_NOSE_SETBACK_M + HALF_MEDIAN_M;
  const toM = lengthM(segment) - inset;
  return toM > inset ? { fromM: inset, toM } : null;
}

function nose(centre: Pose, radiusM: number, ahead: 1 | -1): number[] {
  const flat: number[] = [];
  const forward = { x: Math.cos(centre.heading), y: Math.sin(centre.heading) };
  for (let step = 1; step < NOSE_STEPS; step++) {
    const turn = (step / NOSE_STEPS) * Math.PI;
    const across = -Math.cos(turn) * radiusM * ahead;
    const along = Math.sin(turn) * radiusM * ahead;
    const point = toWorld({
      x: centre.x + forward.y * across + forward.x * along,
      y: centre.y - forward.x * across + forward.y * along,
    });
    flat.push(point.x, point.y);
  }
  return flat;
}

export function medianOutline(segment: Segment, growM: number): number[] {
  const span = medianSpan(segment);
  const radius = HALF_MEDIAN_M + growM;
  if (!span || radius <= 0) return [];
  const marks = stations(segment, span.fromM, span.toM);
  const left: number[] = [];
  const right: number[] = [];
  for (const at of marks) {
    const a = edgePoint(segment, at, -radius);
    const b = edgePoint(segment, at, radius);
    left.push(a.x, a.y);
    right.unshift(b.x, b.y);
  }
  return [
    ...left,
    ...nose(pointAt(segment.shape, span.toM), radius, 1),
    ...right,
    ...nose(pointAt(segment.shape, span.fromM), radius, -1),
  ];
}
