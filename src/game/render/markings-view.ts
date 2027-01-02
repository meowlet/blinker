import { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import {
  innerEdgeM,
  LANE_WIDTH_M,
  offsetRight,
  shapeLengthM,
  type Point,
} from "./geometry";
import { endKey, junctionTrims } from "./junction-shape";
import { drawLaneArrows } from "./lane-arrows";
import { dashes, pieces, without, type Span } from "./line-pattern";
import {
  CENTRE,
  dashedLine,
  DIVIDER,
  DIVIDER_M,
  EDGE,
  EDGE_INSET_M,
  EDGE_LINE_M,
  mixedLine,
  NO_STOPPING,
  solidLine,
} from "./line-strokes";
import { COLOR, WORLD_PER_M } from "./palette";
import { laneEndM, lengthM, outerEdgeM, posToM, toWorld } from "./road-shapes";
import type { Offset } from "./road-shapes";
import { alongShape, ringDividers, ringInnerLanes } from "./ring-shapes";
import {
  drawCrossings,
  drawStopLine,
  STOP_LINE_M,
  hasStopLine,
} from "./stop-lines";

const CROSSING_CLEAR_M = 0.5;
const FAST_ROAD_MKMH = 80_000;

function isFastRoad(segment: Segment): boolean {
  return segment.limits.some((limit) => limit.mkmh >= FAST_ROAD_MKMH);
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

function drawLaneLines(level: Level, target: Graphics, segment: Segment) {
  const end = lengthM(segment);
  const inner = innerEdgeM(segment);
  const gaps = crossingGaps(level, segment);
  const held = hasStopLine(level, segment) ? STOP_LINE_M : 0;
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
  if (!opposite) {
    if (isFastRoad(segment))
      for (const span of without({ fromM: 0, toM: end }, gaps))
        solidLine(target, segment, span, inner + EDGE_INSET_M, EDGE);
  } else if (!segment.median && segment.id < opposite.id)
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

function drawEdge(
  level: Level,
  target: Graphics,
  segment: Segment,
  trims: ReadonlyMap<string, number>,
): void {
  const boundary: Offset = (at) => outerEdgeM(segment, at);
  const edge: Offset = (at) => outerEdgeM(segment, at) - EDGE_INSET_M;
  const fast = isFastRoad(segment);
  const kerbs = segment.kerb.map((kerb) => ({
    fromM: posToM(segment, kerb.from),
    toM: posToM(segment, kerb.to),
    noStopping: kerb.noStopping,
  }));
  const whole = {
    fromM: trims.get(endKey(segment.id, false)) ?? 0,
    toM: lengthM(segment) - (trims.get(endKey(segment.id, true)) ?? 0),
  };
  for (const span of without(whole, crossingGaps(level, segment)))
    for (const piece of pieces(span, kerbs)) {
      const kerb = kerbs.find(
        (k) => k.fromM <= piece.fromM && piece.toM <= k.toM,
      );
      if (!kerb) {
        if (fast) solidLine(target, segment, piece, edge, EDGE);
      } else if (kerb.noStopping)
        solidLine(target, segment, piece, boundary, NO_STOPPING);
      else dashedLine(target, segment, piece, boundary, EDGE);
    }
}

function flat(points: readonly Point[]): number[] {
  return points.map(toWorld).flatMap((point) => [point.x, point.y]);
}

function drawRingNodes(level: Level, target: Graphics): void {
  const inward = -(LANE_WIDTH_M / 2 - EDGE_INSET_M);
  const fastRing = level.segments.some((s) => s.ring && isFastRoad(s));
  for (const junction of level.junctions) {
    for (const divider of ringDividers(level, junction))
      for (const dash of dashes({ fromM: 0, toM: shapeLengthM(divider) }))
        target
          .poly(flat(alongShape(divider, dash.fromM, dash.toM)), false)
          .stroke({ width: DIVIDER_M * WORLD_PER_M, color: COLOR.line });
    for (const lane of ringInnerLanes(level, junction).filter(() => fastRing))
      target
        .poly(
          flat(
            alongShape(lane, 0, shapeLengthM(lane)).map((pose) =>
              offsetRight(pose, inward),
            ),
          ),
          false,
        )
        .stroke({ width: EDGE_LINE_M * WORLD_PER_M, color: COLOR.line });
  }
}

export function createMarkingsView(level: Level): Graphics {
  const markings = new Graphics();
  const trims = junctionTrims(level);
  for (const segment of level.segments) {
    drawLaneLines(level, markings, segment);
    drawEdge(level, markings, segment, trims);
    drawStopLine(level, markings, segment);
  }
  drawRingNodes(level, markings);
  drawCrossings(level, markings);
  drawLaneArrows(level, markings);
  return markings;
}
