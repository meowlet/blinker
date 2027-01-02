import { Graphics } from "pixi.js";

import type { Level } from "@/game/sim/level";

import { LANE_WIDTH_M, pointAt } from "./geometry";
import { junctionShape } from "./junction-shape";
import { drawKerbBand, kerbBands } from "./kerb-bands";
import { medianOutline, medianSpan } from "./median-shape";
import { COLOR, WORLD_PER_M } from "./palette";
import { islandOutline, ringLoops } from "./ring-shapes";
import { lengthM, outerEdgeM, posToM, ribbon, toWorld } from "./road-shapes";

const KERBSTONE_M = 0.5;
const MEDIAN_KERB_M = 0.3;
const SHRUB_EVERY_M = 9;
const SHRUB_RADIUS_M = 0.42;
const ISLAND_OVERLAP_M = 3;
const ISLAND_SHRUBS = 12;
const ISLAND_SHRUB_INSET_M = 5;
const ISLAND_SHRUB_RADIUS_M = 1.2;

function drawFootprint(
  level: Level,
  target: Graphics,
  color: number,
  growM: number,
): void {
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
    const { outline } = junctionShape(level, junction.id);
    if (outline.length < 6) continue;
    target.poly(outline).fill(color);
    if (grow > 0)
      target.poly(outline).stroke({ width: grow * 2, color, join: "round" });
  }
}

function drawIslands(level: Level, target: Graphics): void {
  for (const loop of ringLoops(level)) {
    const rim = islandOutline(loop);
    const flat = rim.map(toWorld).flatMap((point) => [point.x, point.y]);
    if (flat.length < 6) continue;
    target
      .poly(flat)
      .fill(COLOR.median)
      .poly(flat)
      .stroke({
        width: ISLAND_OVERLAP_M * WORLD_PER_M,
        color: COLOR.median,
        join: "round",
      });
    const centre = {
      x: rim.reduce((sum, point) => sum + point.x, 0) / rim.length,
      y: rim.reduce((sum, point) => sum + point.y, 0) / rim.length,
    };
    const every = Math.max(1, Math.round(rim.length / ISLAND_SHRUBS));
    rim.forEach((point, n) => {
      if (n % every !== 0) return;
      const reach = Math.hypot(point.x - centre.x, point.y - centre.y);
      const pull = Math.max(0, 1 - ISLAND_SHRUB_INSET_M / reach);
      const at = toWorld({
        x: centre.x + (point.x - centre.x) * pull,
        y: centre.y + (point.y - centre.y) * pull,
      });
      target.circle(at.x, at.y, ISLAND_SHRUB_RADIUS_M * WORLD_PER_M);
    });
    target.fill(COLOR.medianShade);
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
  drawIslands(level, roads);
  drawFootprint(level, roads, COLOR.kerbstone, KERBSTONE_M);
  drawFootprint(level, roads, COLOR.asphalt, 0);
  drawKerbLanes(level, roads);
  drawMedians(level, roads);
  drawGoal(level, roads);
  return roads;
}
