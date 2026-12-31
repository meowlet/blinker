import type { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { innerEdgeM } from "./geometry";
import { CENTRE_LINE_M, EDGE_INSET_M } from "./line-strokes";
import { COLOR } from "./palette";
import { lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";

export const STOP_LINE_M = 0.5;
const YIELD_BLOCK_M = 0.5;
const YIELD_GAP_M = 0.4;
const STRIPE_M = 0.5;

export function stopLineOf(
  level: Level,
  segment: Segment,
): "stop" | "yield" | null {
  const junction = level.junctions[segment.to];
  if (segment.ring || !junction) return null;
  const leaving = junction.connectors.filter((c) => c.from === segment.id);
  if (junction.lights?.phases.some((p) => p.segmentId === segment.id))
    return "stop";
  if (leaving.some((c) => c.yieldTo.length > 0)) return "yield";
  const ways = new Set(
    leaving.filter((c) => c.turn !== "uturn").map((c) => c.to),
  );
  return ways.size >= 2 ? "stop" : null;
}

export function drawStopLine(level: Level, target: Graphics, segment: Segment) {
  const kind = stopLineOf(level, segment);
  if (!kind) return;
  const end = lengthM(segment);
  const from =
    segment.oppositeId === null || segment.median
      ? innerEdgeM(segment) + EDGE_INSET_M
      : CENTRE_LINE_M / 2;
  const to = outerEdgeM(segment, end) - EDGE_INSET_M;
  const along = [end - STOP_LINE_M, end] as const;
  if (kind === "stop") {
    target.poly(ribbon(segment, ...along, from, to)).fill(COLOR.line);
    return;
  }
  const step = YIELD_BLOCK_M + YIELD_GAP_M;
  const count = Math.floor((to - from + YIELD_GAP_M) / step);
  const first = (from + to - count * step + YIELD_GAP_M) / 2;
  for (let n = 0; n < count; n++)
    target
      .poly(
        ribbon(
          segment,
          ...along,
          first + n * step,
          first + n * step + YIELD_BLOCK_M,
        ),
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
