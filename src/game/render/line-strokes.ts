import type { Graphics } from "pixi.js";

import type { Segment } from "@/game/sim/level";

import { dashes, pieces, type Span } from "./line-pattern";
import { COLOR } from "./palette";
import { ribbon, type Offset } from "./road-shapes";

export const EDGE_LINE_M = 0.3;
export const CENTRE_LINE_M = 0.3;
export const DIVIDER_M = 0.25;
export const EDGE_INSET_M = 0.2;

export type Stroke = { width: number; color: number };
export const EDGE: Stroke = { width: EDGE_LINE_M, color: COLOR.line };
export const NO_STOPPING: Stroke = {
  width: EDGE_LINE_M,
  color: COLOR.centreLine,
};
export const CENTRE: Stroke = { width: CENTRE_LINE_M, color: COLOR.centreLine };
export const DIVIDER: Stroke = { width: DIVIDER_M, color: COLOR.line };

function shifted(offset: Offset, by: number): Offset {
  return typeof offset === "number" ? offset + by : (at) => offset(at) + by;
}

export function solidLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  offset: Offset,
  stroke: Stroke,
): void {
  if (span.toM <= span.fromM) return;
  target
    .poly(
      ribbon(
        segment,
        span.fromM,
        span.toM,
        shifted(offset, -stroke.width / 2),
        shifted(offset, stroke.width / 2),
      ),
    )
    .fill(stroke.color);
}

export function dashedLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  offset: Offset,
  stroke: Stroke,
): void {
  for (const dash of dashes(span))
    solidLine(target, segment, dash, offset, stroke);
}

export function mixedLine(
  target: Graphics,
  segment: Segment,
  spans: readonly Span[],
  solids: readonly Span[],
  offset: Offset,
  stroke: Stroke,
): void {
  for (const span of spans)
    for (const piece of pieces(span, solids))
      (piece.solid ? solidLine : dashedLine)(
        target,
        segment,
        piece,
        offset,
        stroke,
      );
}
