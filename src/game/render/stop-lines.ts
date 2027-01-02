import type { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { innerEdgeM } from "./geometry";
import { CENTRE_LINE_M } from "./line-strokes";
import { COLOR } from "./palette";
import { lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";

export const STOP_LINE_M = 0.5;
const STRIPE_M = 0.5;

export function hasStopLine(level: Level, segment: Segment): boolean {
  const junction = level.junctions[segment.to];
  if (segment.ring || !junction) return false;
  return (
    junction.lights?.phases.some((p) => p.segmentId === segment.id) ?? false
  );
}

export function drawStopLine(level: Level, target: Graphics, segment: Segment) {
  if (!hasStopLine(level, segment)) return;
  const end = lengthM(segment);
  const from =
    segment.oppositeId === null || segment.median
      ? innerEdgeM(segment)
      : CENTRE_LINE_M / 2;
  target
    .poly(
      ribbon(segment, end - STOP_LINE_M, end, from, outerEdgeM(segment, end)),
    )
    .fill(COLOR.line);
}

export function drawCrossings(level: Level, target: Graphics): void {
  for (const crossing of level.crossings) {
    const segment = level.segments[crossing.segmentId];
    if (!segment) continue;
    const fromM = posToM(segment, crossing.from);
    const toM = posToM(segment, crossing.to);
    const outer = outerEdgeM(segment, fromM);
    for (
      let at = innerEdgeM(segment) + STRIPE_M / 2;
      at + STRIPE_M <= outer;
      at += STRIPE_M * 2
    )
      target
        .poly(ribbon(segment, fromM, toM, at, at + STRIPE_M))
        .fill(COLOR.line);
  }
}
