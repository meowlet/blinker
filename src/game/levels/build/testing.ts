import type {
  Connector,
  Junction,
  Level,
  Segment,
  Turn,
} from "@/game/sim/level";

import type { LevelSource, RoadSource } from "./source";

export function segmentOf(level: Level, id: number): Segment {
  const segment = level.segments[id];
  if (!segment) throw new Error(`no segment ${id}`);
  return segment;
}

export function junctionAhead(level: Level, segmentId: number): Junction {
  const junction = level.junctions[segmentOf(level, segmentId).to];
  if (!junction) throw new Error(`segment ${segmentId} ends nowhere`);
  return junction;
}

export function connectorsFrom(
  level: Level,
  segmentId: number,
  lane?: number,
): Connector[] {
  return junctionAhead(level, segmentId).connectors.filter(
    (c) => c.from === segmentId && (lane === undefined || c.fromLane === lane),
  );
}

export function exitsFrom(
  level: Level,
  segmentId: number,
): { to: number; turn: Turn | null }[] {
  const exits = junctionAhead(level, segmentId).exits.find(
    (e) => e.from === segmentId,
  );
  return (exits?.to ?? []).map((to) => ({
    to,
    turn:
      connectorsFrom(level, segmentId).find((c) => c.to === to)?.turn ?? null,
  }));
}

export function exitsFromStart(
  level: Level,
): { to: number; turn: Turn | null }[] {
  return exitsFrom(level, level.start.segmentId);
}

export function isRingSegment(level: Level, id: number): boolean {
  const segment = segmentOf(level, id);
  return [segment.from, segment.to].every(
    (junction) => level.junctions[junction]?.roundabout === true,
  );
}

export function leaveRingConnectors(level: Level): Connector[] {
  return level.junctions
    .filter((junction) => junction.roundabout)
    .flatMap((junction) => junction.connectors)
    .filter((c) => isRingSegment(level, c.from) && !isRingSegment(level, c.to));
}

export function everyNumberIsInteger(value: unknown): boolean {
  if (typeof value === "number") return Number.isInteger(value);
  if (Array.isArray(value)) return value.every(everyNumberIsInteger);
  if (typeof value === "object" && value !== null)
    return Object.values(value).every(everyNumberIsInteger);
  return true;
}

export function shapeLengthM(shape: readonly [number, number][]): number {
  let total = 0;
  shape.forEach(([x, y], index) => {
    const previous = shape[index - 1];
    if (previous)
      total += Math.sqrt((x - previous[0]) ** 2 + (y - previous[1]) ** 2);
  });
  return total / 1000;
}

export function withRoad(
  source: LevelSource,
  id: string,
  change: Partial<RoadSource>,
): LevelSource {
  return {
    ...source,
    roads: source.roads.map((road) =>
      road.id === id ? { ...road, ...change } : road,
    ),
  };
}
