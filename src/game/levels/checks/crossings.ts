import type { Crossing, Level } from "@/game/sim/level";
import { stopDistance } from "@/game/sim/speed";
import {
  CAR_LENGTH,
  CROSSING_REACTION_TICKS,
  FOLLOW_GAP,
  SPEEDING_MARGIN,
} from "@/game/sim/tuning";
import { metres } from "@/game/sim/units";

const WIDEST_M = 12;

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

export function stopReach(level: Level, crossing: Crossing): number {
  const fastest = limitBefore(level, crossing) + SPEEDING_MARGIN;
  return stopDistance(fastest, level.grip) + fastest * CROSSING_REACTION_TICKS;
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
  const road = level.segments[segmentId];
  const room = (road?.length ?? 0) - CAR_LENGTH - FOLLOW_GAP;
  return [
    ...(period > 0 ? [] : ["its period is not above 0"]),
    ...(wait > 0 ? [] : ["its wait is not above 0"]),
    ...(cross > 0 ? [] : ["its walk is not above 0"]),
    ...(timed && wait + cross >= period ? ["it is never clear"] : []),
    ...(from < to ? [] : ["it has no width"]),
    ...(to - from <= metres(WIDEST_M)
      ? []
      : [`it is wider than ${WIDEST_M} m`]),
    ...(road?.ring ? ["it is on a roundabout"] : []),
    ...(from >= stopReach(level, crossing)
      ? []
      : ["it is nearer the start of its segment than a vehicle needs to stop"]),
    ...(to <= room
      ? []
      : ["it leaves no room for a vehicle before the end of its segment"]),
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
