import { POS_PER_METRE } from "@/game/sim/units";

export type Vec = { x: number; y: number };
export type Point = [number, number];

const BEZIER_STEPS = 16;
const UTURN_REACH_M = 6;
const UTURN_DEEPER_M = 2.65;
const EPSILON = 1e-9;

export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const norm = (a: Vec): number => Math.sqrt(dot(a, a));
export const unit = (a: Vec): Vec => scale(a, 1 / norm(a));
export const leftOf = (a: Vec): Vec => ({ x: -a.y, y: a.x });
export const rightOf = (a: Vec): Vec => ({ x: a.y, y: -a.x });

export function at<T>(list: readonly T[], index: number): T {
  const item = list[index < 0 ? list.length + index : index];
  if (item === undefined) throw new Error(`nothing at index ${index}`);
  return item;
}

export function pairs<T>(list: readonly T[]): [T, T][] {
  return list.slice(1).map((item, index) => [at(list, index), item]);
}

export function pathLength(points: readonly Vec[]): number {
  return pairs(points).reduce((sum, [a, b]) => sum + norm(sub(b, a)), 0);
}

export function pointAlong(points: readonly Vec[], distance: number): Vec {
  let travelled = 0;
  for (const [a, b] of pairs(points)) {
    const step = norm(sub(b, a));
    if (step > 0 && travelled + step >= distance)
      return add(a, scale(sub(b, a), (distance - travelled) / step));
    travelled += step;
  }
  return at(points, -1);
}

export function slicePath(
  points: readonly Vec[],
  from: number,
  to: number,
): Vec[] {
  const inside: Vec[] = [];
  let travelled = 0;
  for (const [a, b] of pairs(points)) {
    travelled += norm(sub(b, a));
    if (travelled > from + EPSILON && travelled < to - EPSILON) inside.push(b);
  }
  return [pointAlong(points, from), ...inside, pointAlong(points, to)];
}

export function controlPoint(p0: Vec, d0: Vec, p1: Vec, d1: Vec): Vec {
  const gap = sub(p1, p0);
  const denominator = cross(d0, d1);
  if (Math.abs(denominator) > EPSILON) {
    const ahead = cross(gap, d1) / denominator;
    const behind = -cross(gap, d0) / denominator;
    const reach = 2 * norm(gap);
    if (ahead > 0 && behind > 0 && ahead < reach && behind < reach)
      return add(p0, scale(d0, ahead));
  }
  const middle = add(p0, scale(gap, 0.5));
  if (dot(d0, d1) >= 0) return middle;
  return add(middle, scale(d0, UTURN_REACH_M + norm(gap) / 2));
}

export function bezier(p0: Vec, control: Vec, p1: Vec): Vec[] {
  return Array.from({ length: BEZIER_STEPS + 1 }, (_, index) => {
    const t = index / BEZIER_STEPS;
    const start = scale(p0, (1 - t) * (1 - t));
    const middle = scale(control, 2 * t * (1 - t));
    return add(add(start, middle), scale(p1, t * t));
  });
}

export function halfCircle(p0: Vec, heading: Vec, p1: Vec): Vec[] {
  const centre = scale(add(p0, p1), 0.5);
  const out = sub(p0, centre);
  const forward = scale(unit(heading), norm(out) + UTURN_DEEPER_M);
  return Array.from({ length: BEZIER_STEPS + 1 }, (_, index) => {
    const angle = (Math.PI * index) / BEZIER_STEPS;
    const across = scale(out, Math.cos(angle));
    return add(centre, add(across, scale(forward, Math.sin(angle))));
  });
}

export function toMm(point: Vec): Point {
  return [Math.round(point.x * 1000) + 0, Math.round(point.y * 1000) + 0];
}

export function lengthOf(shape: readonly Point[]): number {
  const mm = pairs(shape).reduce(
    (sum, [a, b]) =>
      sum +
      Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])),
    0,
  );
  return Math.round((mm * POS_PER_METRE) / 1000);
}

function side(a: Point, b: Point, c: Point): number {
  return Math.sign(
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
  );
}

function within(a: Point, b: Point, c: Point): boolean {
  return (
    Math.min(a[0], b[0]) <= c[0] &&
    c[0] <= Math.max(a[0], b[0]) &&
    Math.min(a[1], b[1]) <= c[1] &&
    c[1] <= Math.max(a[1], b[1])
  );
}

function touch(a: Point, b: Point, c: Point, d: Point): boolean {
  const [s1, s2, s3, s4] = [
    side(a, b, c),
    side(a, b, d),
    side(c, d, a),
    side(c, d, b),
  ];
  if (s1 !== s2 && s3 !== s4) return true;
  return (
    (s1 === 0 && within(a, b, c)) ||
    (s2 === 0 && within(a, b, d)) ||
    (s3 === 0 && within(c, d, a)) ||
    (s4 === 0 && within(c, d, b))
  );
}

function pointToLineMm(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const span = dx * dx + dy * dy;
  const along =
    span === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / span;
  const t = Math.min(1, Math.max(0, along));
  const [ox, oy] = [p[0] - a[0] - dx * t, p[1] - a[1] - dy * t];
  return Math.sqrt(ox * ox + oy * oy);
}

function lineGapMm(a: Point, b: Point, c: Point, d: Point): number {
  if (touch(a, b, c, d)) return 0;
  return Math.min(
    pointToLineMm(a, c, d),
    pointToLineMm(b, c, d),
    pointToLineMm(c, a, b),
    pointToLineMm(d, a, b),
  );
}

export function shapeGapMm(a: readonly Point[], b: readonly Point[]): number {
  return Math.min(
    ...pairs(a).flatMap(([a0, a1]) =>
      pairs(b).map(([b0, b1]) => lineGapMm(a0, a1, b0, b1)),
    ),
  );
}
