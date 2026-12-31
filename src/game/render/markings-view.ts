import { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { innerEdgeM, LANE_WIDTH_M } from "./geometry";
import { drawLaneArrows } from "./lane-arrows";
import { COLOR } from "./palette";
import { laneEndM, lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";
import type { Offset } from "./road-shapes";

const LINE_M = 0.3;
const DASH_M = 3;
const GAP_M = 6;
const MIN_DASH_M = 1;
const STOP_LINE_M = 0.6;
const STRIPE_M = 0.5;
const EDGE_INSET_M = 0.25;

type Span = { fromM: number; toM: number };
type Piece = Span & { solid: boolean };

function shifted(offset: Offset, by: number): Offset {
  return typeof offset === "number" ? offset + by : (at) => offset(at) + by;
}

function solidLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  offset: Offset,
  color: number,
): void {
  if (span.toM <= span.fromM) return;
  target
    .poly(
      ribbon(
        segment,
        span.fromM,
        span.toM,
        shifted(offset, -LINE_M / 2),
        shifted(offset, LINE_M / 2),
      ),
    )
    .fill(color);
}

function dashedLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  offset: Offset,
  color: number,
): void {
  for (let at = span.fromM; at + MIN_DASH_M <= span.toM; at += DASH_M + GAP_M)
    solidLine(
      target,
      segment,
      { fromM: at, toM: Math.min(span.toM, at + DASH_M) },
      offset,
      color,
    );
}

function pieces(span: Span, solids: readonly Span[]): Piece[] {
  const cuts = new Set([span.fromM, span.toM]);
  for (const solid of solids)
    for (const at of [solid.fromM, solid.toM])
      if (at > span.fromM && at < span.toM) cuts.add(at);
  const marks = [...cuts].sort((a, b) => a - b);
  const result: Piece[] = [];
  for (let n = 1; n < marks.length; n++) {
    const fromM = marks[n - 1] ?? 0;
    const toM = marks[n] ?? 0;
    const middle = (fromM + toM) / 2;
    const solid = solids.some((s) => s.fromM <= middle && middle <= s.toM);
    result.push({ fromM, toM, solid });
  }
  return result;
}

function mixedLine(
  target: Graphics,
  segment: Segment,
  span: Span,
  solids: readonly Span[],
  offset: Offset,
  color: number,
): void {
  for (const piece of pieces(span, solids))
    (piece.solid ? solidLine : dashedLine)(
      target,
      segment,
      piece,
      offset,
      color,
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

function drawLaneLines(level: Level, target: Graphics, segment: Segment) {
  const end = lengthM(segment);
  const inner = innerEdgeM(segment);
  for (let boundary = 1; boundary < segment.lanes; boundary++)
    mixedLine(
      target,
      segment,
      { fromM: 0, toM: laneEndM(segment, boundary) },
      solidsOf(segment, boundary),
      inner + boundary * LANE_WIDTH_M,
      COLOR.line,
    );
  const opposite =
    segment.oppositeId === null
      ? undefined
      : level.segments[segment.oppositeId];
  if (!opposite || segment.median)
    solidLine(
      target,
      segment,
      { fromM: 0, toM: end },
      inner + EDGE_INSET_M,
      COLOR.line,
    );
  else if (segment.id < opposite.id)
    mixedLine(
      target,
      segment,
      { fromM: 0, toM: end },
      [
        ...solidsOf(segment, 0),
        ...solidsOf(opposite, 0).map((s) => ({
          fromM: end - s.toM,
          toM: end - s.fromM,
        })),
      ],
      0,
      COLOR.centreLine,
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
    if (!kerb) solidLine(target, segment, piece, edge, COLOR.line);
    else if (kerb.noStopping)
      solidLine(target, segment, piece, edge, COLOR.centreLine);
    else dashedLine(target, segment, piece, edge, COLOR.line);
  }
}

function drawStopLine(level: Level, target: Graphics, segment: Segment) {
  if (segment.ring) return;
  const junction = level.junctions[segment.to];
  if (!junction) return;
  const leaving = junction.connectors.filter((c) => c.from === segment.id);
  const ways = new Set(
    leaving.filter((c) => c.turn !== "uturn").map((c) => c.to),
  );
  const yields = leaving.some((c) => c.yieldTo.length > 0);
  const lit = junction.lights?.phases.some((p) => p.segmentId === segment.id);
  if (!yields && !lit && ways.size < 2) return;
  const end = lengthM(segment);
  const inner = innerEdgeM(segment);
  const outer = outerEdgeM(segment, end);
  const span = { fromM: end - STOP_LINE_M, toM: end };
  if (!yields) {
    target
      .poly(ribbon(segment, span.fromM, span.toM, inner, outer))
      .fill(COLOR.line);
    return;
  }
  for (let at = inner + 0.3; at + 0.6 <= outer; at += 1.1)
    target
      .poly(ribbon(segment, span.fromM, span.toM, at, at + 0.6))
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
