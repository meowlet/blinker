import type { Crossing, Level } from "./level";
import type { Car, Place } from "./run-state";
import { stopDistance } from "./speed";
import { CROSSING_REACTION_TICKS, type PenaltyCode } from "./tuning";

export type CrossingPhase = "clear" | "waiting" | "crossing";

export function crossingClock(
  crossing: Crossing,
  tick: number,
): { phase: CrossingPhase; at: number } {
  const { period, offset, wait, cross } = crossing;
  if (period <= 0) return { phase: "clear", at: 0 };
  const at = (((tick - offset) % period) + period) % period;
  if (at < wait) return { phase: "waiting", at };
  if (at < wait + cross) return { phase: "crossing", at: at - wait };
  return { phase: "clear", at: at - wait - cross };
}

export function crossingPhase(crossing: Crossing, tick: number): CrossingPhase {
  return crossingClock(crossing, tick).phase;
}

function nextAhead(level: Level, place: Place): Crossing | null {
  if (place.kind !== "segment") return null;
  let next: Crossing | null = null;
  for (const crossing of level.crossings) {
    if (crossing.segmentId !== place.id || crossing.from < place.pos) continue;
    if (next === null || crossing.from < next.from) next = crossing;
  }
  return next;
}

export function walkersAhead(
  level: Level,
  place: Place,
  tick: number,
): number | null {
  let nearest: number | null = null;
  if (place.kind !== "segment") return nearest;
  for (const crossing of level.crossings) {
    if (crossing.segmentId !== place.id || crossing.from < place.pos) continue;
    if (crossingPhase(crossing, tick) === "clear") continue;
    const away = crossing.from - place.pos;
    if (nearest === null || away < nearest) nearest = away;
  }
  return nearest;
}

export function watchCrossing<T extends Car>(
  level: Level,
  car: T,
  tick: number,
): T {
  const next = nextAhead(level, car.place);
  const phase = next ? crossingPhase(next, tick) : "clear";
  let could: boolean | null = null;
  if (next && phase === "crossing") could = car.couldStopForCrossing;
  else if (next && phase === "waiting")
    could =
      car.couldStopForCrossing ??
      stopDistance(car.speed, level.grip) +
        car.speed * CROSSING_REACTION_TICKS <=
        next.from - car.place.pos;
  return could === car.couldStopForCrossing
    ? car
    : { ...car, couldStopForCrossing: could };
}

function entered(crossing: Crossing, before: Place, after: Place): boolean {
  const { segmentId, from } = crossing;
  const wasOn = before.kind === "segment" && before.id === segmentId;
  const isOn = after.kind === "segment" && after.id === segmentId;
  if (wasOn) return before.pos <= from && (!isOn || after.pos > from);
  return isOn && after.pos > from;
}

export function judgeWalkers(
  level: Level,
  before: Place,
  car: Car,
  tick: number,
): { car: Car; codes: PenaltyCode[]; hit: boolean } {
  const codes: PenaltyCode[] = [];
  let hit = false;
  let any = false;
  for (const crossing of level.crossings) {
    if (!entered(crossing, before, car.place)) continue;
    any = true;
    const phase = crossingPhase(crossing, tick);
    if (phase === "crossing") hit = true;
    else if (phase === "waiting" && car.couldStopForCrossing !== false)
      codes.push("NO_YIELD");
  }
  const next =
    any && car.couldStopForCrossing !== null
      ? { ...car, couldStopForCrossing: null }
      : car;
  return { car: next, codes, hit };
}
