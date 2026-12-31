import type { Crossing, Level } from "@/game/sim/level";
import { stopDistance } from "@/game/sim/speed";
import { CROSSING_REACTION_TICKS } from "@/game/sim/tuning";

function limitBefore(level: Level, crossing: Crossing): number {
  const limits = level.segments[crossing.segmentId]?.limits ?? [];
  return Math.max(
    0,
    ...limits
      .filter((limit) => limit.from <= crossing.from)
      .map((limit) => limit.mkmh),
  );
}

function reachedInTime(level: Level, crossing: Crossing): boolean {
  const limit = limitBefore(level, crossing);
  if (limit <= 0) return true;
  const within =
    stopDistance(limit, level.grip) + limit * CROSSING_REACTION_TICKS - 1;
  return Math.floor(within / limit) < crossing.wait;
}

function errorsOf(level: Level, crossing: Crossing, index: number) {
  const { period, wait, cross, from, to, segmentId } = crossing;
  const timed = period > 0 && wait >= 0 && cross >= 0;
  const over = level.crossings
    .map((other, n) => ({ other, n }))
    .filter(
      ({ other, n }) =>
        n < index &&
        other.segmentId === segmentId &&
        other.from < to &&
        from < other.to,
    );
  return [
    ...(period > 0 ? [] : ["its period is not above 0"]),
    ...(wait > 0 ? [] : ["its wait is not above 0"]),
    ...(cross > 0 ? [] : ["its walk is not above 0"]),
    ...(timed && wait + cross >= period ? ["it is never clear"] : []),
    ...(from < to ? [] : ["it has no width"]),
    ...(reachedInTime(level, crossing)
      ? []
      : ["its wait is too short for a vehicle at the limit to reach it"]),
    ...over.map(({ n }) => `it overlaps crossing ${n}`),
  ];
}

export function crossingErrors(level: Level): string[] {
  return level.crossings.flatMap((crossing, index) =>
    errorsOf(level, crossing, index).map(
      (error) => `crossing ${index}: ${error}`,
    ),
  );
}
