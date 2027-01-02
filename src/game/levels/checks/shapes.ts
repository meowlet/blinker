import type { Level } from "@/game/sim/level";
import { POS_PER_METRE } from "@/game/sim/units";

const MAX_SHAPE_DRIFT_M = 0.5;

export function fractions(value: unknown, path: string): string[] {
  if (typeof value === "number")
    return Number.isInteger(value) ? [] : [`${path} is not an integer`];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    fractions(child, `${path}.${key}`),
  );
}

function driftM(length: number, points: readonly [number, number][]): number {
  let mm = 0;
  points.forEach(([x, y], index) => {
    const previous = points[index - 1];
    if (!previous) return;
    const [dx, dy] = [x - previous[0], y - previous[1]];
    mm += Math.sqrt(dx * dx + dy * dy);
  });
  return Math.abs(length / POS_PER_METRE - mm / 1000);
}

export function shapeErrors(level: Level): string[] {
  const connectors = level.junctions.flatMap((junction) =>
    junction.connectors.map((connector) => ({
      name: `junction ${junction.id} connector ${connector.id}`,
      ...connector,
    })),
  );
  const segments = level.segments.map((segment) => ({
    name: `segment ${segment.id}`,
    ...segment,
  }));
  return [...segments, ...connectors]
    .filter((item) => driftM(item.length, item.shape) > MAX_SHAPE_DRIFT_M)
    .map((item) => `${item.name}: length is more than 0.5 m off its shape`);
}
