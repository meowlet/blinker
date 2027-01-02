import type { Connector, Level } from "@/game/sim/level";

type Point = [number, number];
import { CAR_CLEARANCE_MM } from "@/game/sim/tuning";

function toSegment(point: Point, from: Point, to: Point): number {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const span = dx * dx + dy * dy;
  const along =
    span === 0
      ? 0
      : ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) / span;
  const t = Math.min(1, Math.max(0, along));
  const [x, y] = [from[0] + t * dx - point[0], from[1] + t * dy - point[1]];
  return Math.sqrt(x * x + y * y);
}

function gapMm(a: readonly Point[], b: readonly Point[]): number {
  const near = (points: readonly Point[], line: readonly Point[]) =>
    points.flatMap((point) =>
      line.slice(1).map((to, n) => toSegment(point, line[n] ?? to, to)),
    );
  return Math.min(...near(a, b), ...near(b, a));
}

function sideBySide(one: Connector, two: Connector): boolean {
  return (
    one.from === two.from &&
    one.to === two.to &&
    one.fromLane !== two.fromLane &&
    one.toLane !== two.toLane
  );
}

export function turnErrors(level: Level): string[] {
  return level.junctions.flatMap((junction) =>
    junction.connectors.flatMap((one) =>
      junction.connectors
        .filter((two) => two.id > one.id && sideBySide(one, two))
        .filter((two) => gapMm(one.shape, two.shape) < CAR_CLEARANCE_MM)
        .map(
          (two) =>
            `junction ${junction.id}: connectors ${one.id} and ${two.id} turn side by side closer than two cars can pass`,
        ),
    ),
  );
}

export function ringExitErrors(level: Level): string[] {
  const onRing = (id: number) => level.segments[id]?.ring === true;
  return level.junctions
    .filter((junction) => junction.roundabout)
    .flatMap((junction) =>
      junction.connectors
        .filter((out) => onRing(out.from) && !onRing(out.to))
        .flatMap((out) =>
          junction.connectors
            .filter(
              (stay) =>
                stay.from === out.from &&
                onRing(stay.to) &&
                stay.fromLane > out.fromLane,
            )
            .flatMap((stay) => {
              const across = `junction ${junction.id}: connector ${out.id} leaves the ring across ${stay.id}`;
              return [
                ...(out.yieldTo.includes(stay.id)
                  ? []
                  : [`${across} without giving way`]),
                ...(out.conflicts.includes(stay.id)
                  ? []
                  : [`${across} and the crossing is not recorded`]),
              ];
            }),
        ),
    );
}
