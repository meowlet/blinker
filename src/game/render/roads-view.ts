import { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { LANE_WIDTH_M, pointAt } from "./geometry";
import { medianOutline, medianSpan } from "./median-shape";
import { COLOR, WORLD_PER_M } from "./palette";
import {
  convexHull,
  junctionCorners,
  laneEndM,
  lengthM,
  outerEdgeM,
  posToM,
  ribbon,
  shapeToWorld,
  toWorld,
} from "./road-shapes";

const KERBSTONE_M = 0.5;
const KERB_TAPER_M = 6;
const MEDIAN_KERB_M = 0.3;
const SHRUB_EVERY_M = 9;
const SHRUB_RADIUS_M = 0.42;
const ROUND = { cap: "round", join: "round" } as const;

type KerbBand = {
  marks: readonly [number, number, number, number];
  noStopping: boolean;
};

function kerbBands(segment: Segment): KerbBand[] {
  const end = lengthM(segment);
  const ranges = segment.kerb.map((kerb) => ({
    fromM: posToM(segment, kerb.from),
    toM: posToM(segment, kerb.to),
    noStopping: kerb.noStopping,
  }));
  return ranges.map(({ fromM, toM, noStopping }) => {
    const joinsBefore = ranges.some((other) => other.toM === fromM);
    const joinsAfter = ranges.some((other) => other.fromM === toM);
    const lead = joinsBefore ? 0 : KERB_TAPER_M;
    const tail = joinsAfter ? 0 : KERB_TAPER_M;
    const before = fromM >= lead ? fromM - lead : fromM;
    const after = toM <= end - tail ? toM + tail : toM;
    return {
      marks: [before, before + lead, after - tail, after],
      noStopping,
    };
  });
}

function drawKerbBand(
  target: Graphics,
  segment: Segment,
  band: KerbBand,
  color: number,
  growM: number,
): void {
  const [before, full, fullTo, after] = band.marks;
  const width = (at: number) => {
    const rise = full > before ? (at - before) / (full - before) : 1;
    const fall = after > fullTo ? (after - at) / (after - fullTo) : 1;
    return LANE_WIDTH_M * Math.min(1, Math.max(0, Math.min(rise, fall)));
  };
  const cuts = [before - growM, full, fullTo, after + growM];
  for (let n = 1; n < cuts.length; n++) {
    const fromM = cuts[n - 1] ?? 0;
    const toM = cuts[n] ?? 0;
    if (toM <= fromM) continue;
    target
      .poly(
        ribbon(
          segment,
          fromM,
          toM,
          (at) => outerEdgeM(segment, at),
          (at) => outerEdgeM(segment, at) + width(at) + growM,
        ),
      )
      .fill(color);
  }
}

function drawFootprint(
  level: Level,
  target: Graphics,
  color: number,
  growM: number,
): void {
  const lane = LANE_WIDTH_M * WORLD_PER_M;
  const grow = growM * WORLD_PER_M;
  for (const segment of level.segments) {
    const end = lengthM(segment);
    target
      .poly(
        ribbon(
          segment,
          0,
          end,
          -growM,
          (at) => outerEdgeM(segment, at) + growM,
        ),
      )
      .fill(color);
    for (const band of kerbBands(segment))
      drawKerbBand(target, segment, band, color, growM);
  }
  for (const junction of level.junctions) {
    const hull = convexHull(junctionCorners(level, junction.id));
    if (hull.length >= 6) {
      target.poly(hull).fill(color);
      if (grow > 0)
        target.poly(hull).stroke({ width: grow * 2, color, join: "round" });
    }
    for (const connector of junction.connectors) {
      const from = level.segments[connector.from];
      if (from && laneEndM(from, connector.fromLane) < lengthM(from)) continue;
      const path = shapeToWorld(connector.shape);
      if (connector.turn === "uturn") target.poly(path).fill(color);
      target
        .poly(path, false)
        .stroke({ width: lane + grow * 2, color, ...ROUND });
    }
  }
}

function drawKerbLanes(level: Level, target: Graphics): void {
  for (const segment of level.segments)
    for (const band of kerbBands(segment))
      drawKerbBand(
        target,
        segment,
        band,
        band.noStopping ? COLOR.noStopping : COLOR.kerbLane,
        0,
      );
}

function drawMedians(level: Level, target: Graphics): void {
  for (const segment of level.segments) {
    const span = medianSpan(segment);
    if (!span || (segment.oppositeId ?? -1) < segment.id) continue;
    target.poly(medianOutline(segment, 0)).fill(COLOR.kerbstone);
    target.poly(medianOutline(segment, -MEDIAN_KERB_M)).fill(COLOR.median);
    const count = Math.floor((span.toM - span.fromM) / SHRUB_EVERY_M);
    const first = (span.fromM + span.toM - count * SHRUB_EVERY_M) / 2;
    for (let n = 0; n <= count; n++) {
      const at = toWorld(pointAt(segment.shape, first + n * SHRUB_EVERY_M));
      target.circle(at.x, at.y, SHRUB_RADIUS_M * WORLD_PER_M);
    }
    target.fill(COLOR.medianShade);
  }
}

function drawGoal(level: Level, target: Graphics): void {
  const segment = level.segments[level.goal.segmentId];
  if (!segment) return;
  const zone = ribbon(
    segment,
    posToM(segment, level.goal.from),
    posToM(segment, level.goal.to),
    (at) => outerEdgeM(segment, at) + 0.3,
    (at) => outerEdgeM(segment, at) + LANE_WIDTH_M - 0.3,
  );
  target
    .poly(zone)
    .fill({ color: COLOR.goal, alpha: 0.35 })
    .poly(zone)
    .stroke({ width: 0.3 * WORLD_PER_M, color: COLOR.goal });
}

export function createRoadsView(level: Level): Graphics {
  const roads = new Graphics();
  drawFootprint(level, roads, COLOR.kerbstone, KERBSTONE_M);
  drawFootprint(level, roads, COLOR.asphalt, 0);
  drawKerbLanes(level, roads);
  drawMedians(level, roads);
  drawGoal(level, roads);
  return roads;
}
