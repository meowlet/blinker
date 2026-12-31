import type { Connector, Junction, Level, Segment } from "@/game/sim/level";

import {
  pointAt,
  shapeLengthM,
  type Point,
  type Pose,
  type Shape,
} from "./geometry";

export function ringLoops(level: Level): Segment[][] {
  const left = new Set(level.segments.filter((s) => s.ring).map((s) => s.id));
  const loops: Segment[][] = [];
  for (const start of level.segments) {
    if (!left.has(start.id)) continue;
    const loop: Segment[] = [];
    let next: Segment | undefined = start;
    while (next && left.has(next.id)) {
      left.delete(next.id);
      loop.push(next);
      const at: number = next.to;
      next = level.segments.find((s) => s.ring && s.from === at);
    }
    loops.push(loop);
  }
  return loops;
}

export function islandOutline(loop: readonly Segment[]): Point[] {
  return loop.flatMap((segment) =>
    segment.shape.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })),
  );
}

function throughRing(level: Level, junction: Junction): Connector[] {
  return junction.connectors.filter(
    (c) =>
      c.fromLane === c.toLane &&
      level.segments[c.from]?.ring &&
      level.segments[c.to]?.ring,
  );
}

export function ringInnerLanes(level: Level, junction: Junction): Shape[] {
  return throughRing(level, junction)
    .filter((c) => c.fromLane === 0)
    .map((c) => c.shape);
}

export function ringDividers(level: Level, junction: Junction): Shape[] {
  const through = throughRing(level, junction);
  const dividers: Shape[] = [];
  for (const inner of through) {
    const outer = through.find(
      (c) =>
        c.from === inner.from &&
        c.to === inner.to &&
        c.fromLane === inner.fromLane + 1,
    );
    if (!outer || outer.shape.length !== inner.shape.length) continue;
    dividers.push(
      inner.shape.map(([x, y], n) => {
        const [ox, oy] = outer.shape[n] ?? [x, y];
        return [(x + ox) / 2, (y + oy) / 2] as const;
      }),
    );
  }
  return dividers;
}

export function alongShape(shape: Shape, fromM: number, toM: number): Pose[] {
  const points: Pose[] = [];
  const end = Math.min(toM, shapeLengthM(shape));
  for (let at = fromM; at < end; at += 0.5) points.push(pointAt(shape, at));
  points.push(pointAt(shape, end));
  return points;
}
