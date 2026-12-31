import { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { innerEdgeM, LANE_WIDTH_M } from "./geometry";
import { drawLaneArrows } from "./lane-arrows";
import { dashes, pieces, without, type Span } from "./line-pattern";
import { medianOutline } from "./median-shape";
import { COLOR, WORLD_PER_M } from "./palette";
import { laneEndM, lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";
import type { Offset } from "./road-shapes";

const EDGE_LINE_M = 0.3;
const CENTRE_LINE_M = 0.3;
const DIVIDER_M = 0.25;
export const STOP_LINE_M = 0.5;
const YIELD_BLOCK_M = 0.5;
const YIELD_GAP_M = 0.4;
const STRIPE_M = 0.5;
const EDGE_INSET_M = 0.25;
const CROSSING_CLEAR_M = 0.5;

type Stroke = { width: number; color: number };
const EDGE: Stroke = { width: EDGE_LINE_M, color: COLOR.line };
const NO_STOPPING: Stroke = { width: EDGE_LINE_M, color: COLOR.centreLine };
const CENTRE: Stroke = { width: CENTRE_LINE_M, color: COLOR.centreLine };
const DIVIDER: Stroke = { width: DIVIDER_M, color: COLOR.line };

function shifted(offset: Offset, by: number): Offset {
  return typeof offset === "number" ? offset + by : (at) => offset(at) + by;
}

function solidLine(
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

function dashedLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  offset: Offset,
  stroke: Stroke,
): void {
  for (const dash of dashes(span))
    solidLine(target, segment, dash, offset, stroke);
}

function mixedLine(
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

function solidsOf(segment: Segment, boundary: number): Span[] {
  return segment.solid
    .filter((line) => line.boundary === boundary)
    .map((line) => ({
      fromM: posToM(segment, line.from),
      toM: posToM(segment, line.to),
    }));
}

function crossingGaps(level: Level, segment: Segment): Span[] {
  return level.crossings
    .filter((crossing) => crossing.segmentId === segment.id)
    .map((crossing) => ({
      fromM: posToM(segment, crossing.from) - CROSSING_CLEAR_M,
      toM: posToM(segment, crossing.to) + CROSSING_CLEAR_M,
    }));
}

function reversed(spans: readonly Span[], end: number): Span[] {
  return spans.map((span) => ({
    fromM: end - span.toM,
    toM: end - span.fromM,
  }));
}

function stopLineOf(level: Level, segment: Segment): "stop" | "yield" | null {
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

function drawLaneLines(level: Level, target: Graphics, segment: Segment) {
  const end = lengthM(segment);
  const inner = innerEdgeM(segment);
  const gaps = crossingGaps(level, segment);
  const held = stopLineOf(level, segment) ? STOP_LINE_M : 0;
  for (let boundary = 1; boundary < segment.lanes; boundary++)
    mixedLine(
      target,
      segment,
      without(
        { fromM: 0, toM: Math.min(laneEndM(segment, boundary), end - held) },
        gaps,
      ),
      solidsOf(segment, boundary),
      inner + boundary * LANE_WIDTH_M,
      DIVIDER,
    );
  const opposite =
    segment.oppositeId === null
      ? undefined
      : level.segments[segment.oppositeId];
  if (!opposite)
    solidLine(target, segment, { fromM: 0, toM: end }, EDGE_INSET_M, EDGE);
  else if (segment.id > opposite.id) return;
  else if (segment.median) {
    const loop = medianOutline(segment, EDGE_INSET_M);
    if (loop.length > 0)
      target.poly(loop).stroke({
        width: EDGE_LINE_M * WORLD_PER_M,
        color: COLOR.line,
        join: "round",
      });
  } else
    mixedLine(
      target,
      segment,
      without({ fromM: 0, toM: end }, [
        ...gaps,
        ...reversed(crossingGaps(level, opposite), end),
      ]),
      [...solidsOf(segment, 0), ...reversed(solidsOf(opposite, 0), end)],
      0,
      CENTRE,
    );
}

function drawEdge(target: Graphics, segment: Segment): void {
  const edge: Offset = (at) => outerEdgeM(segment, at) - EDGE_INSET_M;
  const kerbs = segment.kerb.map((kerb) => ({
    fromM: posToM(segment, kerb.from),
    toM: posToM(segment, kerb.to),
    noStopping: kerb.noStopping,
  }));
  for (const piece of pieces({ fromM: 0, toM: lengthM(segment) }, kerbs)) {
    const kerb = kerbs.find(
      (k) => k.fromM <= piece.fromM && piece.toM <= k.toM,
    );
    if (!kerb) solidLine(target, segment, piece, edge, EDGE);
    else if (kerb.noStopping)
      solidLine(target, segment, piece, edge, NO_STOPPING);
    else dashedLine(target, segment, piece, edge, EDGE);
  }
}

function drawStopLine(level: Level, target: Graphics, segment: Segment) {
  const kind = stopLineOf(level, segment);
  if (!kind) return;
  const end = lengthM(segment);
  const from =
    segment.oppositeId === null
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

function drawCrossings(level: Level, target: Graphics): void {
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

export function createMarkingsView(level: Level): Graphics {
  const markings = new Graphics();
  for (const segment of level.segments) {
    drawLaneLines(level, markings, segment);
    drawEdge(markings, segment);
    drawStopLine(level, markings, segment);
  }
  drawCrossings(level, markings);
  drawLaneArrows(level, markings);
  return markings;
}
