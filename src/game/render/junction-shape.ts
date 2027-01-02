import type { Level } from "@/game/sim/level";

import {
  innerEdgeM,
  LANE_WIDTH_M,
  offsetRight,
  pointAt,
  type Point,
} from "./geometry";
import { convexHull, lengthM, outerEdgeM, toWorld } from "./road-shapes";

const FILLET_STEPS = 8;
const BULB_STEPS = 20;
const FAR = 4;

type Corner = { point: Point; away: Point; arm: number; key: string | null };
type Meeting = { at: Point; alongA: number; alongB: number };

export type JunctionShape = {
  outline: number[];
  trims: Map<string, number>;
};

export function endKey(segmentId: number, atEnd: boolean): string {
  return `${segmentId}:${atEnd ? "end" : "start"}`;
}

function cornersOf(level: Level, junctionId: number): Corner[] {
  const corners: Corner[] = [];
  for (const segment of level.segments) {
    if (segment.from === segment.to) continue;
    for (const atEnd of [true, false]) {
      if ((atEnd ? segment.to : segment.from) !== junctionId) continue;
      const at = atEnd ? lengthM(segment) : 0;
      const pose = pointAt(segment.shape, at);
      const sign = atEnd ? -1 : 1;
      const away = {
        x: Math.cos(pose.heading) * sign,
        y: Math.sin(pose.heading) * sign,
      };
      const lone = segment.oppositeId === null;
      const arm = Math.min(segment.id, segment.oppositeId ?? segment.id);
      if (lone)
        corners.push({
          point: offsetRight(pose, innerEdgeM(segment)),
          away,
          arm,
          key: null,
        });
      corners.push({
        point: offsetRight(pose, outerEdgeM(segment, at)),
        away,
        arm,
        key: endKey(segment.id, atEnd),
      });
    }
  }
  return corners;
}

function meet(a: Corner, b: Corner): Meeting | null {
  const cross = a.away.x * b.away.y - a.away.y * b.away.x;
  if (Math.abs(cross) < 0.05) return null;
  const dx = b.point.x - a.point.x;
  const dy = b.point.y - a.point.y;
  const alongA = (dx * b.away.y - dy * b.away.x) / cross;
  const alongB = (dx * a.away.y - dy * a.away.x) / cross;
  const reach = FAR * Math.hypot(dx, dy);
  if (Math.abs(alongA) > reach || Math.abs(alongB) > reach) return null;
  return {
    at: {
      x: a.point.x + a.away.x * alongA,
      y: a.point.y + a.away.y * alongA,
    },
    alongA,
    alongB,
  };
}

function fillet(from: Point, control: Point, to: Point): Point[] {
  const points: Point[] = [];
  for (let step = 1; step < FILLET_STEPS; step++) {
    const t = step / FILLET_STEPS;
    const a = (1 - t) * (1 - t);
    const b = 2 * t * (1 - t);
    const c = t * t;
    points.push({
      x: a * from.x + b * control.x + c * to.x,
      y: a * from.y + b * control.y + c * to.y,
    });
  }
  return points;
}

function bulb(level: Level, junctionId: number, corners: Corner[]): Point[] {
  const first = corners[0];
  if (!first) return [];
  const mouth = middle(corners.map((corner) => corner.point));
  const out = { x: -first.away.x, y: -first.away.y };
  const side = { x: -out.y, y: out.x };
  let depth = 0;
  let half = 0;
  for (const corner of corners)
    half = Math.max(
      half,
      Math.abs(
        (corner.point.x - mouth.x) * side.x +
          (corner.point.y - mouth.y) * side.y,
      ),
    );
  for (const connector of level.junctions[junctionId]?.connectors ?? [])
    for (const [x, y] of connector.shape) {
      const dx = x / 1000 - mouth.x;
      const dy = y / 1000 - mouth.y;
      depth = Math.max(depth, dx * out.x + dy * out.y + LANE_WIDTH_M / 2);
      half = Math.max(
        half,
        Math.abs(dx * side.x + dy * side.y) + LANE_WIDTH_M / 2,
      );
    }
  depth = Math.max(depth, half / 2);
  const points = corners.map((corner) => corner.point);
  for (let step = 0; step <= BULB_STEPS; step++) {
    const turn = (step / BULB_STEPS) * Math.PI;
    const across = Math.cos(turn) * half;
    const along = Math.sin(turn) * depth;
    points.push({
      x: mouth.x + side.x * across + out.x * along,
      y: mouth.y + side.y * across + out.y * along,
    });
  }
  return points;
}

function middle(points: readonly Point[]): Point {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

function ringed(corners: readonly Corner[]): Corner[] {
  const arms = new Map<number, Corner[]>();
  for (const corner of corners)
    arms.set(corner.arm, [...(arms.get(corner.arm) ?? []), corner]);
  const mouths = [...arms.values()].map((own) => ({
    own,
    at: middle(own.map((corner) => corner.point)),
  }));
  const centre = middle(mouths.map((mouth) => mouth.at));
  const angle = (at: Point) => Math.atan2(at.y - centre.y, at.x - centre.x);
  return mouths
    .sort((a, b) => angle(a.at) - angle(b.at))
    .flatMap(({ own, at }) => {
      const across = (c: Corner) =>
        c.away.x * (c.point.y - at.y) - c.away.y * (c.point.x - at.x);
      return [...own].sort((a, b) => across(a) - across(b));
    });
}

function sweep(a: Corner, b: Corner): Point[] {
  const reach = Math.hypot(b.point.x - a.point.x, b.point.y - a.point.y) / 2;
  const points: Point[] = [];
  for (let step = 1; step < FILLET_STEPS; step++) {
    const t = step / FILLET_STEPS;
    const u = 1 - t;
    const mid = 3 * u * t;
    points.push({
      x:
        u * u * u * a.point.x +
        mid * u * (a.point.x - a.away.x * reach) +
        mid * t * (b.point.x - b.away.x * reach) +
        t * t * t * b.point.x,
      y:
        u * u * u * a.point.y +
        mid * u * (a.point.y - a.away.y * reach) +
        mid * t * (b.point.y - b.away.y * reach) +
        t * t * t * b.point.y,
    });
  }
  return points;
}

export function junctionShape(level: Level, junctionId: number): JunctionShape {
  const trims = new Map<string, number>();
  const corners = cornersOf(level, junctionId);
  if (new Set(corners.map((corner) => corner.arm)).size < 2)
    return {
      outline: convexHull(bulb(level, junctionId, corners).map(toWorld)),
      trims,
    };
  const round = ringed(corners);
  const joints = round.map((a, n) => {
    const b = round[(n + 1) % round.length] ?? a;
    return a.arm === b.arm ? null : meet(a, b);
  });
  const crossed = (joint: Meeting | null | undefined) =>
    !!joint && joint.alongA > 0 && joint.alongB > 0;
  const outline: Point[] = [];
  round.forEach((a, n) => {
    const b = round[(n + 1) % round.length] ?? a;
    const before = joints[(n + round.length - 1) % round.length];
    const joint = joints[n];
    if (!crossed(before) && !crossed(joint)) outline.push(a.point);
    if (a.arm === b.arm) return;
    if (!joint) outline.push(...sweep(a, b));
    else if (crossed(joint)) {
      outline.push(joint.at);
      if (a.key) trims.set(a.key, joint.alongA);
      if (b.key) trims.set(b.key, joint.alongB);
    } else if (joint.alongA < 0 && joint.alongB < 0)
      outline.push(...fillet(a.point, joint.at, b.point));
  });
  return {
    outline: outline.map(toWorld).flatMap((point) => [point.x, point.y]),
    trims,
  };
}

export function junctionTrims(level: Level): Map<string, number> {
  const trims = new Map<string, number>();
  for (const junction of level.junctions)
    for (const [key, trim] of junctionShape(level, junction.id).trims)
      trims.set(key, trim);
  return trims;
}
