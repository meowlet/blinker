import type { Level } from "@/game/sim/level";

import { LANE_WIDTH_M, type Point } from "./geometry";
import { junctionShape } from "./junction-shape";
import { kerbBands } from "./kerb-bands";
import { WORLD_PER_M } from "./palette";
import { islandOutline, ringLoops } from "./ring-shapes";
import { lengthM, outerEdgeM, posToM, ribbon } from "./road-shapes";

export type Roads = { streets: number[][][]; rest: number[][] };

const built = new WeakMap<Level, Roads>();

function drawable(surface: number[]): boolean {
  return surface.length >= 6;
}

function streetsOf(level: Level): number[][][] {
  return level.segments.map((segment) => {
    const edge = (at: number) => outerEdgeM(segment, at);
    const beyond = (at: number) => edge(at) + LANE_WIDTH_M;
    const surfaces = [ribbon(segment, 0, lengthM(segment), 0, edge)];
    for (const { marks } of kerbBands(segment))
      surfaces.push(ribbon(segment, marks[0], marks[3], edge, beyond));
    if (segment.id === level.goal.segmentId)
      surfaces.push(
        ribbon(
          segment,
          posToM(segment, level.goal.from),
          posToM(segment, level.goal.to),
          edge,
          beyond,
        ),
      );
    return surfaces.filter(drawable);
  });
}

export function roadSurfaces(level: Level): Roads {
  const known = built.get(level);
  if (known) return known;
  const rest: number[][] = [];
  for (const junction of level.junctions)
    rest.push(junctionShape(level, junction.id).outline);
  for (const loop of ringLoops(level))
    rest.push(
      islandOutline(loop).flatMap((point) => [
        point.x * WORLD_PER_M,
        -point.y * WORLD_PER_M,
      ]),
    );
  const roads = { streets: streetsOf(level), rest: rest.filter(drawable) };
  built.set(level, roads);
  return roads;
}

export function toEdge(
  point: Point,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const span = dx * dx + dy * dy;
  const part =
    span > 0
      ? Math.min(
          1,
          Math.max(0, ((point.x - ax) * dx + (point.y - ay) * dy) / span),
        )
      : 0;
  return Math.hypot(point.x - ax - dx * part, point.y - ay - dy * part);
}

export function distanceToSurface(point: Point, surface: number[]): number {
  let inside = false;
  let nearest = Infinity;
  const count = surface.length / 2;
  for (let n = 0; n < count; n++) {
    const ax = surface[n * 2] ?? 0;
    const ay = surface[n * 2 + 1] ?? 0;
    const bx = surface[((n + 1) % count) * 2] ?? 0;
    const by = surface[((n + 1) % count) * 2 + 1] ?? 0;
    if (
      ay > point.y !== by > point.y &&
      point.x < ax + ((point.y - ay) / (by - ay)) * (bx - ax)
    )
      inside = !inside;
    nearest = Math.min(nearest, toEdge(point, ax, ay, bx, by));
  }
  return inside ? 0 : nearest;
}

export function surfaceGapM(point: Point, surfaces: number[][]): number {
  let nearest = Infinity;
  for (const surface of surfaces)
    nearest = Math.min(nearest, distanceToSurface(point, surface));
  return nearest / WORLD_PER_M;
}
