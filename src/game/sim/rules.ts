import { segmentOf, type Level, type Segment } from "./level";
import type { Car } from "./run-state";
import {
  SIGNAL_MIN_TICKS,
  SPEEDING_MARGIN,
  SPEEDING_TICKS,
  type PenaltyCode,
} from "./tuning";

export function limitAt(segment: Segment, pos: number): number {
  let mkmh: number | null = null;
  for (const limit of segment.limits) {
    if (limit.from <= pos) mkmh = limit.mkmh;
  }
  if (mkmh === null)
    throw new Error(`segment ${segment.id} has no limit at ${pos}`);
  return mkmh;
}

function speedingTicks(level: Level, car: Car): number {
  const { place } = car;
  if (place.kind !== "segment") return car.speedingTicks;
  const limit = limitAt(segmentOf(level, place.id), place.pos);
  return car.speed > limit + SPEEDING_MARGIN ? car.speedingTicks + 1 : 0;
}

export type Side = "left" | "right";

export function signalPenalty(
  car: Pick<Car, "signal" | "signalTicks">,
  side: Side,
): PenaltyCode | null {
  if (car.signal === "off") return "NO_SIGNAL";
  if (car.signal !== side) return "WRONG_SIGNAL";
  return car.signalTicks < SIGNAL_MIN_TICKS ? "LATE_SIGNAL" : null;
}

export function onSolidLine(
  road: Segment,
  boundary: number,
  pos: number,
): boolean {
  return road.solid.some(
    (line) => line.boundary === boundary && line.from <= pos && pos <= line.to,
  );
}

function crossesSolid(level: Level, car: Car): boolean {
  const { place, laneChange } = car;
  if (place.kind !== "segment" || laneChange === null) return false;
  const boundary = Math.max(place.lane, laneChange.to);
  return onSolidLine(segmentOf(level, place.id), boundary, place.pos);
}

export function checkRules(
  level: Level,
  car: Car,
): { car: Car; codes: PenaltyCode[] } {
  const codes: PenaltyCode[] = [];
  let next = car;
  const ticks = speedingTicks(level, car);
  if (ticks !== car.speedingTicks) {
    next = { ...next, speedingTicks: ticks };
    if (ticks === SPEEDING_TICKS + 1) codes.push("SPEEDING");
  }
  const { laneChange } = next;
  if (laneChange && !laneChange.solidCrossed && crossesSolid(level, next)) {
    next = { ...next, laneChange: { ...laneChange, solidCrossed: true } };
    codes.push("SOLID_LINE");
  }
  return { car: next, codes };
}
