import { Graphics } from "pixi.js";

import type { Level, Segment } from "@/game/sim/level";

import { HALF_MEDIAN_M, LANE_WIDTH_M } from "./geometry";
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
} from "./road-shapes";

const KERBSTONE_M = 0.5;
const ROUND = { cap: "round", join: "round" } as const;

function kerbRanges(segment: Segment) {
  return segment.kerb.map((kerb) => ({
    fromM: posToM(segment, kerb.from),
    toM: posToM(segment, kerb.to),
    noStopping: kerb.noStopping,
  }));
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
    for (const kerb of kerbRanges(segment))
      target
        .poly(
          ribbon(
            segment,
            kerb.fromM - growM,
            kerb.toM + growM,
            (at) => outerEdgeM(segment, at),
            (at) => outerEdgeM(segment, at) + LANE_WIDTH_M + growM,
          ),
        )
        .fill(color);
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
      target
        .poly(shapeToWorld(connector.shape), false)
        .stroke({ width: lane + grow * 2, color, ...ROUND });
    }
  }
}

function drawKerbLanes(level: Level, target: Graphics): void {
  for (const segment of level.segments) {
    for (const kerb of kerbRanges(segment))
      target
        .poly(
          ribbon(
            segment,
            kerb.fromM,
            kerb.toM,
            (at) => outerEdgeM(segment, at),
            (at) => outerEdgeM(segment, at) + LANE_WIDTH_M,
          ),
        )
        .fill(kerb.noStopping ? COLOR.noStopping : COLOR.kerbLane);
    if (segment.median)
      target
        .poly(ribbon(segment, 0, lengthM(segment), 0, HALF_MEDIAN_M))
        .fill(COLOR.median);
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
  drawGoal(level, roads);
  return roads;
}
